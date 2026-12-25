"use client";
import { type MotionValue, useMotionValue } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";

// Un seul AudioContext pour toute l'app : les navigateurs en limitent le nombre.
let ctx: AudioContext | null = null;

/** À appeler dans un geste utilisateur (clic) : les navigateurs bloquent l'audio sinon. */
export async function getAudioContext(): Promise<AudioContext> {
  ctx ??= new AudioContext();
  if (ctx.state === "suspended") await ctx.resume();
  return ctx;
}

function makeAnalyser(context: AudioContext): AnalyserNode {
  const analyser = context.createAnalyser();
  analyser.fftSize = 256;
  analyser.smoothingTimeConstant = 0.75;
  return analyser;
}

function base64ToArrayBuffer(b64: string): ArrayBuffer {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

let clipSource: AudioBufferSourceNode | null = null;

/** Joue un court extrait WAV en base64 (un mot), en coupant l'extrait précédent. */
export async function playClip(b64: string): Promise<void> {
  const context = await getAudioContext();
  const buffer = await context.decodeAudioData(base64ToArrayBuffer(b64));
  try {
    clipSource?.stop();
  } catch {
    // déjà terminé
  }
  const src = context.createBufferSource();
  src.buffer = buffer;
  src.connect(context.destination);
  src.start();
  clipSource = src;
  await new Promise<void>((resolve) => (src.onended = () => resolve()));
}

/** Prononciation par la voix du navigateur : secours quand l'audio de Causette n'est plus disponible. */
export function speakWithBrowser(word: string, lang: "fr" | "en"): Promise<void> {
  return new Promise((resolve) => {
    if (!("speechSynthesis" in window)) return resolve();
    const u = new SpeechSynthesisUtterance(word);
    u.lang = lang === "fr" ? "fr-FR" : "en-US";
    u.rate = 0.85;
    u.onend = () => resolve();
    u.onerror = () => resolve();
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
  });
}

/** Enregistre le micro et expose un analyseur pour animer l'onde pendant l'enregistrement. */
export function useRecorder() {
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const stream = useRef<MediaStream | null>(null);
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);

  async function start() {
    const context = await getAudioContext();
    const s = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true },
    });
    stream.current = s;
    const an = makeAnalyser(context);
    context.createMediaStreamSource(s).connect(an); // pas relié aux haut-parleurs : pas d'écho
    // Safari ne gère pas le webm : on prend le premier format supporté
    const mimeType = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"].find((t) =>
      MediaRecorder.isTypeSupported(t),
    );
    const r = new MediaRecorder(s, mimeType ? { mimeType } : undefined);
    chunks.current = [];
    r.ondataavailable = (e) => chunks.current.push(e.data);
    r.start();
    recorder.current = r;
    setAnalyser(an);
  }

  function stop(): Promise<Blob> {
    return new Promise((resolve) => {
      const r = recorder.current;
      const done = () => {
        stream.current?.getTracks().forEach((t) => t.stop());
        stream.current = null;
        recorder.current = null;
        setAnalyser(null);
        resolve(new Blob(chunks.current, { type: r?.mimeType || "audio/webm" }));
      };
      if (!r || r.state === "inactive") return done();
      r.onstop = done;
      r.stop();
    });
  }

  // Libère le micro si on quitte la page en plein enregistrement
  useEffect(() => () => stream.current?.getTracks().forEach((t) => t.stop()), []);

  return { analyser, start, stop };
}

/**
 * File de lecture des phrases de Causette : chacune est jouée dès qu'elle arrive, à la suite de la
 * précédente. Un seul analyseur pour toute la réponse : l'orbe ne retombe pas entre deux phrases.
 */
class SpeechQueue {
  private items: string[] = [];
  private active = false; // une réponse est en cours (begin… end)
  private closed = true; // plus aucune phrase à venir
  private busy = false; // une phrase est en décodage ou en lecture
  private session = 0; // change à chaque arrêt : les fins de lecture d'une réponse coupée sont ignorées
  private source: AudioBufferSourceNode | null = null;
  private node: AnalyserNode | null = null;
  private onDone?: () => void;

  constructor(private readonly setAnalyser: (a: AnalyserNode | null) => void) {}

  /** Nouvelle réponse (coupe la précédente). `onDone` : appelé une fois la dernière phrase jouée. */
  begin = (onDone?: () => void) => {
    this.stop();
    this.active = true;
    this.closed = false;
    this.onDone = onDone;
  };

  push = (b64: string) => {
    if (!this.active) return; // réponse coupée (l'apprenant a repris la parole) : on ne la joue plus
    this.items.push(b64);
    if (!this.busy) void this.next();
  };

  /** Toutes les phrases sont arrivées. */
  end = () => {
    if (!this.active) return;
    this.closed = true;
    if (!this.busy && this.items.length === 0) this.finish();
  };

  stop = () => {
    this.session++;
    this.items = [];
    this.active = false;
    this.closed = true;
    this.busy = false;
    this.onDone = undefined;
    if (this.source) {
      this.source.onended = null;
      try {
        this.source.stop();
      } catch {
        // déjà arrêtée
      }
      this.source = null;
    }
    this.node = null;
    this.setAnalyser(null);
  };

  private finish() {
    const done = this.onDone;
    this.active = false;
    this.onDone = undefined;
    this.node = null;
    this.setAnalyser(null);
    done?.();
  }

  private async next() {
    const id = this.session;
    const b64 = this.items.shift();
    if (b64 === undefined) {
      this.busy = false;
      if (this.closed) this.finish();
      return;
    }
    this.busy = true;
    const context = await getAudioContext();
    let buffer: AudioBuffer;
    try {
      buffer = await context.decodeAudioData(base64ToArrayBuffer(b64));
    } catch {
      if (id === this.session) void this.next(); // phrase illisible : on passe à la suivante
      return;
    }
    if (id !== this.session) return;
    if (!this.node) {
      this.node = makeAnalyser(context);
      this.node.connect(context.destination);
      this.setAnalyser(this.node);
    }
    const src = context.createBufferSource();
    src.buffer = buffer;
    src.connect(this.node);
    src.onended = () => {
      this.source = null;
      if (id === this.session) void this.next();
    };
    src.start();
    this.source = src;
  }
}

/**
 * Joue la voix de Causette et expose un analyseur pour faire vibrer l'orbe à son rythme.
 * `play` : un seul WAV (accueil, réécoute) ; `begin` / `push` / `end` : une réponse dite phrase par phrase.
 * Fonctions stables : utilisables dans les dépendances d'un effet.
 */
export function useAudioPlayer() {
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const [queue] = useState(() => new SpeechQueue(setAnalyser));

  const play = useCallback(
    async (b64: string, onEnded?: () => void) => {
      queue.begin(onEnded);
      queue.push(b64);
      queue.end();
    },
    [queue],
  );

  useEffect(() => () => queue.stop(), [queue]);

  return { analyser, play, stop: queue.stop, begin: queue.begin, push: queue.push, end: queue.end };
}

/** Volume instantané (0 à 1) d'un analyseur, mis à jour à chaque image sans re-rendu React. */
export function useAudioLevel(analyser: AnalyserNode | null): MotionValue<number> {
  const level = useMotionValue(0);
  useEffect(() => {
    if (!analyser) {
      level.set(0);
      return;
    }
    const data = new Uint8Array(analyser.fftSize);
    let raf = 0;
    const tick = () => {
      analyser.getByteTimeDomainData(data);
      let sum = 0;
      for (const v of data) {
        const x = (v - 128) / 128;
        sum += x * x;
      }
      level.set(Math.min(1, Math.sqrt(sum / data.length) * 4)); // la parole tourne autour de 0,05–0,25
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [analyser, level]);
  return level;
}

// Mode mains libres : réglages de la détection du silence (volume RMS brut du micro, 0 à 1)
const SILENCE_AFTER_SPEECH_MS = 1_800; // un apprenant cherche ses mots : on lui laisse le temps
const MIN_SPEECH_MS = 250; // en dessous, c'était un bruit (toux, clic), pas une phrase
const NOTHING_HEARD_MS = 8_000; // personne ne parle : on met en pause plutôt que d'écouter sans fin
const MAX_RECORDING_MS = 60_000;

/**
 * Mains libres : surveille le micro pendant l'enregistrement et prévient quand l'apprenant
 * s'est tu (onSilence), ou s'il n'a rien dit du tout (onNothing). Le seuil s'adapte au bruit
 * de la pièce, mesuré au début et quand personne ne parle.
 */
export function useSilenceDetector(
  analyser: AnalyserNode | null,
  enabled: boolean,
  handlers: { onSilence: () => void; onNothing: () => void },
) {
  const latest = useRef(handlers);
  useEffect(() => {
    latest.current = handlers; // toujours les fonctions du dernier rendu
  });

  useEffect(() => {
    if (!analyser || !enabled) return;
    const data = new Float32Array(analyser.fftSize);
    const start = performance.now();
    let last = start;
    let floor = 0.01; // bruit de fond estimé
    const calibration: number[] = []; // volumes des 300 premières ms
    let calibrating = true;
    let spokenMs = 0;
    let lastVoice = 0;
    let fired = false;
    const id = window.setInterval(() => {
      if (fired) return;
      const now = performance.now();
      const dt = now - last;
      last = now;
      analyser.getFloatTimeDomainData(data);
      let sum = 0;
      for (const x of data) sum += x * x;
      const rms = Math.sqrt(sum / data.length);
      if (calibrating && now - start < 300) {
        calibration.push(rms);
        return;
      }
      if (calibrating) {
        // Plafonné : si l'apprenant parle dès le départ, le « bruit » mesuré est sa voix
        floor = Math.min(0.03, Math.max(0.003, calibration.reduce((a, b) => a + b, 0) / (calibration.length || 1)));
        calibrating = false;
      }
      const threshold = Math.max(0.015, floor * 3);
      if (rms > threshold) {
        spokenMs += dt;
        lastVoice = now;
      } else {
        floor = Math.min(0.03, floor * 0.98 + rms * 0.02); // le bruit de la pièce peut changer
      }
      const heard = spokenMs >= MIN_SPEECH_MS;
      if ((heard && now - lastVoice > SILENCE_AFTER_SPEECH_MS) || now - start > MAX_RECORDING_MS) {
        fired = true;
        latest.current.onSilence();
      } else if (!heard && now - start > NOTHING_HEARD_MS) {
        fired = true;
        latest.current.onNothing();
      }
    }, 50);
    return () => window.clearInterval(id);
  }, [analyser, enabled]);
}

const HANDS_FREE_KEY = "causette-hands-free";

export function readHandsFree(): boolean {
  try {
    return localStorage.getItem(HANDS_FREE_KEY) === "1";
  } catch {
    return false;
  }
}

export function saveHandsFree(on: boolean) {
  try {
    localStorage.setItem(HANDS_FREE_KEY, on ? "1" : "0");
  } catch {
    // stockage refusé : le choix vaut pour cette visite
  }
}
