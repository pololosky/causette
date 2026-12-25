import type { ScenarioId } from "./scenarios";
const API = process.env.NEXT_PUBLIC_API_URL!;
let cached: { token: string; exp: number } | null = null;

async function getToken(): Promise<string> {
  if (cached && Date.now() < cached.exp) return cached.token;
  const r = await fetch("/api/token", { method: "POST" });
  if (!r.ok) throw new Error(`Jeton refusé (${r.status})`);
  const { token } = await r.json();
  cached = { token, exp: Date.now() + 14 * 60 * 1000 }; // renouvelé avant expiration
  return token;
}

/** Délai maximal d'une requête : au-delà, on abandonne avec un message clair. */
const TIMEOUT_MS = 45_000; // les réponses en streaming ont leur propre délai (STREAM_IDLE_MS)

/** Erreur quand Causette met trop de temps (pas quand l'utilisateur annule lui-même). */
export class TimeoutError extends Error {
  constructor() {
    super("Causette met trop de temps à répondre. Réessaie dans un instant.");
  }
}

/** Abandonne la requête après `ms`, ou plus tôt si `signal` (bouton Annuler) est déclenché. */
async function fetchWithTimeout(url: string, init: RequestInit, ms: number, signal?: AbortSignal): Promise<Response> {
  const ctrl = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    ctrl.abort();
  }, ms);
  const onAbort = () => ctrl.abort();
  signal?.addEventListener("abort", onAbort);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } catch (e) {
    if (timedOut) throw new TimeoutError();
    throw e; // annulation par l'utilisateur (AbortError) ou réseau coupé
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
  }
}

/** Vrai si l'erreur vient du bouton Annuler (à ne pas afficher comme une panne). */
export function isAbort(e: unknown): boolean {
  return e instanceof DOMException && e.name === "AbortError";
}

export type Lang = "fr" | "en";
export type Level = "A1" | "A2" | "B1" | "B2" | "C1";
export type Correction = { original: string; corrected: string; explanation: string };
/** Mot probablement mal prononcé (mode oral uniquement). */
export type Pronunciation = {
  word: string; // mot que l'utilisateur voulait dire (deviné par le tuteur)
  heard?: string; // mot compris par la reconnaissance vocale
  confidence: number; // confiance de la reconnaissance vocale (0–1)
  phonetic: string; // prononciation simplifiée, ex. « srii »
  tip: string; // astuce dans la langue maternelle
  user_audio_b64?: string | null; // le mot tel que l'utilisateur l'a dit (non conservé après rechargement)
  correct_audio_b64?: string | null; // le mot bien prononcé par Causette (idem)
};
/** `scenario` absent (anciens réglages enregistrés) = discussion libre. */
export type Settings = { native_lang: Lang; target_lang: Lang; level: Level; scenario?: ScenarioId };
export type Msg = { role: "user" | "assistant"; content: string };

export type Mode = "writing" | "speaking";

/** Événements des réponses en streaming (une ligne JSON chacun), dans leur ordre d'arrivée. */
export type StreamEvent =
  | { type: "transcript"; text: string } // oral : ce que l'apprenant a dit ("" = rien entendu)
  | { type: "reply_delta"; text: string } // morceau de la réponse, à ajouter au texte déjà reçu
  | { type: "reply"; text: string } // réponse complète : fait foi
  | { type: "corrections"; corrections: Correction[] }
  | { type: "mission"; done: string[] } // mise en situation : toutes les étapes réussies jusqu'ici
  | { type: "audio"; index: number; text: string; audio_b64: string | null } // une phrase dite
  | { type: "audio_end" } // plus aucune phrase à venir
  | { type: "pronunciation"; pronunciation: Pronunciation[] }
  | { type: "done"; provider: string | null };

/**
 * Délai maximal SANS NOUVEL ÉVÉNEMENT (pas pour toute la réponse, qui arrive par morceaux).
 * À l'oral, le premier événement attend la transcription : plus long au tout premier appel (chargement des modèles).
 */
const STREAM_IDLE_MS = { voice: 90_000, chat: 45_000 };

/** Lit une réponse NDJSON (un objet JSON par ligne) et rend ses événements un à un. */
async function* streamEvents(url: string, init: RequestInit, idleMs: number, signal?: AbortSignal): AsyncGenerator<StreamEvent> {
  const ctrl = new AbortController();
  let timedOut = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const arm = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      timedOut = true;
      ctrl.abort();
    }, idleMs);
  };
  const onAbort = () => ctrl.abort();
  signal?.addEventListener("abort", onAbort);
  arm();
  try {
    const r = await fetch(url, { ...init, signal: ctrl.signal });
    if (!r.ok || !r.body) throw new Error(`Erreur ${r.status}`);
    const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = "";
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      arm();
      buffer += value;
      let nl: number;
      while ((nl = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, nl).trim();
        buffer = buffer.slice(nl + 1);
        if (!line) continue;
        const event = JSON.parse(line) as StreamEvent | { type: "error"; message: string };
        if (event.type === "error") throw new Error(event.message);
        yield event;
      }
    }
  } catch (e) {
    if (timedOut) throw new TimeoutError();
    throw e; // annulation par l'utilisateur (AbortError), réseau coupé, erreur du serveur
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
    ctrl.abort(); // arrêt anticipé de la lecture : le serveur arrête aussi
  }
}

/** Mode écrit : la réponse s'affiche pendant qu'elle s'écrit. */
export async function* streamChat(
  s: Settings,
  message: string,
  history: Msg[],
  missionDone: string[] = [], // étapes déjà réussies (le tuteur sait ce qu'il reste)
  signal?: AbortSignal,
): AsyncGenerator<StreamEvent> {
  yield* streamEvents(
    `${API}/api/chat/stream`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${await getToken()}` },
      body: JSON.stringify({ ...s, message, history, mission_done: missionDone }),
    },
    STREAM_IDLE_MS.chat,
    signal,
  );
}

/** Mode oral : transcription, puis réponse écrite au fil de l'eau et dite phrase par phrase. */
export async function* streamVoice(
  s: Settings,
  audio: Blob,
  history: Msg[],
  missionDone: string[] = [],
  signal?: AbortSignal,
): AsyncGenerator<StreamEvent> {
  const form = new FormData();
  const ext = audio.type.includes("mp4") ? "mp4" : "webm";
  form.append("audio", audio, `audio.${ext}`);
  form.append("native_lang", s.native_lang);
  form.append("target_lang", s.target_lang);
  form.append("level", s.level);
  form.append("scenario", s.scenario ?? "free");
  form.append("history", JSON.stringify(history));
  form.append("mission_done", JSON.stringify(missionDone));
  yield* streamEvents(
    `${API}/api/voice/stream`,
    { method: "POST", headers: { Authorization: `Bearer ${await getToken()}` }, body: form },
    STREAM_IDLE_MS.voice,
    signal,
  );
}

async function postJSON<T>(path: string, body: unknown): Promise<T> {
  const r = await fetchWithTimeout(
    `${API}${path}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${await getToken()}` },
      body: JSON.stringify(body),
    },
    TIMEOUT_MS,
  );
  if (!r.ok) throw new Error(`Erreur ${r.status}`);
  return r.json();
}

/** Traduit plusieurs textes en un seul appel (transcription du mode oral). */
export async function translateTexts(texts: string[], source: Lang, target: Lang): Promise<string[]> {
  const data = await postJSON<{ translations: string[] }>("/api/translate", { texts, source_lang: source, target_lang: target });
  return data.translations;
}

// Voix déjà produites (accueil, réponses, mots) : réécouter ne relance pas la synthèse.
// En mémoire seulement : trop lourd pour le localStorage.
const speechCache = new Map<string, string>();
const speechKey = (text: string, lang: Lang, speed: number) => `${lang}|${speed}|${text}`;

export function rememberSpeech(text: string, lang: Lang, speed: number, b64: string) {
  speechCache.set(speechKey(text, lang, speed), b64);
  if (speechCache.size > 60) speechCache.delete(speechCache.keys().next().value!); // le plus ancien
}

/** Fait dire un texte par la voix de Causette (WAV base64). speed 0.75 = plus lentement. */
export async function speak(text: string, lang: Lang, speed = 1): Promise<string> {
  const cached = speechCache.get(speechKey(text, lang, speed));
  if (cached) return cached;
  const { audio_b64 } = await postJSON<{ audio_b64: string }>("/api/tts", { text, lang, speed });
  rememberSpeech(text, lang, speed, audio_b64);
  return audio_b64;
}

export type Suggestion = { text: string; translation: string };

/** Bouton « Aide-moi » : idées de réponse au dernier message de Causette. */
export async function suggestReplies(s: Settings, history: Msg[]): Promise<Suggestion[]> {
  const data = await postJSON<{ suggestions: Suggestion[] }>("/api/suggest", { ...s, history });
  return data.suggestions;
}

export type Summary = {
  headline: string; // une phrase d'ensemble
  strengths: { text: string; quote: string }[]; // quote : passage de l'apprenant qui le prouve
  mistakes: { pattern: string; explanation: string; examples: { original: string; corrected: string }[] }[];
  vocabulary: { word: string; translation: string }[];
  tip: string;
};

/** Bilan de fin de conversation (fautes qui reviennent, vocabulaire, points forts, conseil). */
export function summarize(
  s: Settings,
  mode: Mode,
  messages: Msg[],
  corrections: Correction[],
  mispronounced: string[],
): Promise<Summary> {
  return postJSON<Summary>("/api/summary", { ...s, mode, messages, corrections, mispronounced });
}

export type WordInfo = { translation: string; note: string };

/** Mot touché dans la transcription : sa traduction dans le sens de la phrase. */
export function lookupWord(word: string, sentence: string, source: Lang, target: Lang): Promise<WordInfo> {
  return postJSON<WordInfo>("/api/word", { word, sentence, source_lang: source, target_lang: target });
}

export const LANG_LABELS: Record<Lang, { name: string; inFrench: string }> = {
  fr: { name: "Français", inFrench: "français" },
  en: { name: "English", inFrench: "anglais" },
};

export const LEVELS: { value: Level; label: string }[] = [
  { value: "A1", label: "Débutant" },
  { value: "A2", label: "Élémentaire" },
  { value: "B1", label: "Intermédiaire" },
  { value: "B2", label: "Avancé" },
  { value: "C1", label: "Expert" },
];
