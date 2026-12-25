"use client";
import { Loader2, RotateCcw, Snail, Sparkles, Volume2, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  type Correction,
  isAbort,
  LANG_LABELS,
  type Pronunciation,
  type Settings,
  speak,
  streamVoice,
  translateTexts,
} from "@/lib/api";
import {
  playClip,
  readHandsFree,
  saveHandsFree,
  speakWithBrowser,
  useAudioLevel,
  useAudioPlayer,
  useRecorder,
  useSilenceDetector,
} from "@/lib/audio";
import { conversationKey, toHistory, usePersistentMessages } from "@/lib/conversation";
import { announceSteps, openMissionEnd } from "@/lib/mission";
import { missionDone, type ScenarioId } from "@/lib/scenarios";
import { greetingFor } from "@/lib/settings";
import type { ChatMessage } from "@/components/MessageBubble";
import CorrectionsDialog from "@/components/CorrectionsDialog";
import { countCorrections } from "@/components/CorrectionsRecap";
import Header, { type HeaderProps } from "@/components/Header";
import MissionCard from "@/components/MissionCard";
import SummaryDialog from "@/components/SummaryDialog";
import HelpButton from "./HelpButton";
import MicButton from "./MicButton";
import Orb, { type OrbState } from "./Orb";
import TranscriptPanel from "./TranscriptPanel";

type Status = "idle" | "recording" | "thinking" | "speaking";
type Panel = "help" | "transcript" | null;

const SLOW = 0.75; // vitesse du bouton « Plus lentement »
const TRANSLATE_BATCH = 40; // maximum accepté par /api/translate
const SLOW_NOTICE_MS = 12_000; // au-delà, on explique que la première réponse est plus longue

type SummaryProps = {
  summaryOpen: boolean;
  onCloseSummary: () => void;
  onNewConversation: () => void;
  onSwitchScenario: (id: ScenarioId) => void;
};

export default function SpeakingRoom({
  settings,
  header,
  summaryOpen,
  onCloseSummary,
  onNewConversation,
  onSwitchScenario,
}: { settings: Settings; header: HeaderProps } & SummaryProps) {
  const greeting = greetingFor(settings);
  const [status, setStatus] = useState<Status>("idle");
  // Commence par le message d'accueil ; sauvegardés dans le navigateur (survivent au rechargement)
  const [messages, setMessages] = usePersistentMessages(conversationKey("speaking", settings), () => [
    { role: "assistant", content: greeting },
  ]);
  // Conversation neuve : Causette dit son message d'accueil à voix haute
  const [greetOnStart] = useState(() => messages.length === 1);
  const [preparing, setPreparing] = useState(greetOnStart); // voix de l'accueil en préparation
  // L'utilisateur a pris la parole (ou réécouté) avant que la voix de l'accueil soit prête :
  // l'effet ci-dessous s'interrompt et l'accueil n'est pas joué par-dessus.
  const [greetingCancelled, setGreetingCancelled] = useState(false);
  const [unseen, setUnseen] = useState(0);
  const [translating, setTranslating] = useState(false);
  const [replaying, setReplaying] = useState<number | null>(null); // vitesse en cours de chargement
  const [panel, setPanel] = useState<Panel>(null); // un seul panneau ouvert à la fois
  const [slow, setSlow] = useState(false); // la réponse se fait attendre
  const request = useRef<AbortController | null>(null); // pour le bouton « Annuler »
  // Mains libres : l'enregistrement s'arrête seul quand on se tait, et reprend après chaque réponse de Causette
  const [handsFree, setHandsFree] = useState(readHandsFree);
  const stopping = useRef(false); // un seul envoi par enregistrement (silence détecté + clic en même temps)
  const turn = useRef(0); // augmente à chaque prise de parole : la réponse en cours n'est plus dite
  const [recapOpen, setRecapOpen] = useState(false); // récapitulatif de toutes les corrections (en-tête)
  const helpedAt = useRef<number | null>(null); // « Aide-moi » ouvert : indice du prochain message de l'apprenant
  const missionEnd = useRef(false); // mission accomplie à ce tour : l'écran de fin s'ouvre quand Causette a fini
  const done = missionDone(messages); // étapes de la mission réussies (mise en situation)

  const recorder = useRecorder();
  const player = useAudioPlayer();
  const { play: playVoice } = player;
  const micLevel = useAudioLevel(recorder.analyser);
  const voiceLevel = useAudioLevel(player.analyser);

  // Fin d'une phrase de Causette (accueil, réponse, réécoute) : en mains libres, on réécoute aussitôt.
  // Passé par une ref : les fonctions de lecture la gardent pendant toute la phrase, la valeur reste à jour.
  const afterSpeech = useRef(() => setStatus("idle"));
  useEffect(() => {
    afterSpeech.current = () => {
      setStatus("idle");
      if (missionEnd.current) {
        // Causette a conclu la scène : le score, sans relancer l'écoute en mains libres
        missionEnd.current = false;
        openMissionEnd(header.onSummary);
        return;
      }
      if (handsFree) void startRecording();
    };
  });
  const onSpeechEnd = useCallback(() => afterSpeech.current(), []);

  useSilenceDetector(recorder.analyser, handsFree && status === "recording", {
    onSilence: () => void stopAndSend(),
    onNothing: () => void pauseListening(),
  });

  useEffect(() => {
    if (!greetOnStart || greetingCancelled) return;
    let cancelled = false; // démontage, annulation (ou double montage du mode strict en dev)
    speak(greeting, settings.target_lang)
      .then(async (b64) => {
        if (cancelled) return;
        setPreparing(false);
        setStatus("speaking");
        await playVoice(b64, onSpeechEnd);
      })
      .catch(() => {
        // pas de voix : l'accueil reste lisible dans la transcription
        if (!cancelled) setPreparing(false);
      });
    return () => {
      cancelled = true;
    };
  }, [greetOnStart, greetingCancelled, greeting, settings.target_lang, playVoice, onSpeechEnd]);

  // Traduit en un seul appel (par lot de 40) tous les messages qui n'ont pas encore de traduction.
  // Les traductions sont gardées avec les messages (pas de nouvel appel en revenant à l'original).
  const translateMissing = useCallback(async () => {
    const todo = [...new Set(messages.filter((m) => m.translation === undefined && m.content).map((m) => m.content))];
    if (todo.length === 0) return true;
    setTranslating(true);
    try {
      const done = new Map<string, string>();
      for (let i = 0; i < todo.length; i += TRANSLATE_BATCH) {
        const batch = todo.slice(i, i + TRANSLATE_BATCH);
        const out = await translateTexts(batch, settings.target_lang, settings.native_lang);
        batch.forEach((t, j) => done.set(t, out[j]));
      }
      // Une traduction vide garde le texte d'origine (sinon le message serait redemandé sans fin)
      setMessages((ms) =>
        ms.map((m) => (m.translation !== undefined || !done.has(m.content) ? m : { ...m, translation: done.get(m.content) || m.content })),
      );
      return true;
    } catch (e) {
      toast.error("Traduction impossible", { description: e instanceof Error ? e.message : undefined });
      return false;
    } finally {
      setTranslating(false);
    }
  }, [messages, settings.target_lang, settings.native_lang, setMessages]);

  const lang = LANG_LABELS[settings.target_lang].inFrench;
  const lastReply = messages.findLast((m) => m.role === "assistant");
  const hint: Record<Status, string> = {
    idle: preparing
      ? "Causette se prépare à te parler…"
      : handsFree
        ? "Mains libres en pause : appuie sur le micro pour reprendre"
        : messages.length === 1
          ? `Appuie sur le micro et parle en ${lang}`
          : "À toi ! Appuie sur le micro pour répondre",
    recording: handsFree ? "Je t'écoute… j'envoie dès que tu te tais" : "Je t'écoute… appuie à nouveau quand tu as fini",
    thinking: slow ? "Encore un instant… la première réponse est plus longue" : "Causette réfléchit…",
    speaking: "Causette te répond",
  };
  const orbState: OrbState = status === "recording" ? "listening" : status === "idle" && preparing ? "thinking" : status;

  /** Réécoute la dernière réponse de Causette, à vitesse normale ou ralentie. */
  async function replay(speed: number) {
    if (!lastReply) return;
    setGreetingCancelled(true);
    setPreparing(false);
    setReplaying(speed);
    try {
      const b64 = await speak(lastReply.content, settings.target_lang, speed);
      setStatus("speaking");
      await playVoice(b64, onSpeechEnd);
    } catch (e) {
      setStatus("idle");
      toast.error("Voix indisponible", { description: e instanceof Error ? e.message : undefined });
    } finally {
      setReplaying(null);
    }
  }

  async function startRecording() {
    setGreetingCancelled(true);
    setPreparing(false);
    player.stop(); // on peut couper la parole à Causette
    setPanel((p) => (p === "transcript" ? null : p)); // sur mobile, le panneau cache l'écran : on le ferme
    stopping.current = false;
    turn.current++;
    try {
      await recorder.start();
      navigator.vibrate?.(20); // petit retour haptique sur mobile
      setStatus("recording");
    } catch {
      setStatus("idle");
      toast.error("Micro inaccessible", { description: "Autorise l'accès au micro dans ton navigateur, puis réessaie." });
    }
  }

  function cancel() {
    request.current?.abort();
  }

  /** Mains libres, personne ne parle : on coupe le micro sans rien envoyer, jusqu'au prochain appui. */
  async function pauseListening() {
    if (stopping.current) return;
    stopping.current = true;
    await recorder.stop();
    setStatus("idle");
    toast("Je n'entends rien", { description: "Appuie sur le micro quand tu veux reprendre." });
  }

  function toggleHandsFree() {
    const on = !handsFree;
    setHandsFree(on);
    saveHandsFree(on);
    // Activé pendant que Causette attend : elle écoute tout de suite
    if (on && status === "idle" && !preparing) void startRecording();
  }

  async function stopAndSend() {
    if (stopping.current) return;
    stopping.current = true;
    const blob = await recorder.stop();
    navigator.vibrate?.([15, 40, 15]);
    if (blob.size < 1000) {
      setStatus("idle");
      toast("Enregistrement trop court", { description: "Maintiens la parole un peu plus longtemps." });
      return;
    }
    setStatus("thinking");
    setSlow(false);
    const slowTimer = setTimeout(() => setSlow(true), SLOW_NOTICE_MS);
    const ctrl = new AbortController();
    request.current = ctrl;
    const history = toHistory(messages);
    const mine = turn.current; // l'apprenant reprend la parole pendant la réponse : la suite n'est plus dite
    // Les deux messages de ce tour (l'apprenant, puis Causette) sont ajoutés dès la transcription
    const userIdx = messages.length;
    const patch = (i: number, change: Partial<ChatMessage>) =>
      setMessages((m) => m.map((x, j) => (j === i ? { ...x, ...change } : x)));
    let added = false;
    let reply = "";
    let replyDone = false;
    let speaking = false; // la première phrase est arrivée : Causette parle
    let notified = 0; // notifications déjà programmées, pour les espacer
    try {
      for await (const ev of streamVoice(settings, blob, history, done, ctrl.signal)) {
        if (ev.type === "transcript") {
          if (!ev.text) {
            setStatus("idle");
            toast("Je n'ai rien entendu", { description: "Parle un peu plus fort ou plus près du micro." });
            return;
          }
          const helped = helpedAt.current === userIdx;
          helpedAt.current = null;
          setMessages((m) => [
            ...m,
            { role: "user", content: ev.text, pronunciation: [], ...(helped && { helped }) },
            { role: "assistant", content: "" },
          ]);
          added = true;
        } else if (ev.type === "reply_delta" || ev.type === "reply") {
          // La réponse s'écrit dans la transcription pendant que la voix se prépare
          reply = ev.type === "reply" ? ev.text : reply + ev.text;
          replyDone ||= ev.type === "reply";
          patch(userIdx + 1, { content: reply });
        } else if (ev.type === "corrections") {
          patch(userIdx, { corrections: ev.corrections });
          notifyCorrections(ev.corrections, notified);
          notified += ev.corrections.length;
          if (panel !== "transcript") setUnseen((n) => n + ev.corrections.length);
        } else if (ev.type === "mission") {
          patch(userIdx + 1, { mission: ev.done });
          if (announceSteps(settings.scenario, done, ev.done)) missionEnd.current = true;
        } else if (ev.type === "audio") {
          if (turn.current !== mine) continue;
          if (!speaking) {
            speaking = true;
            clearTimeout(slowTimer);
            setStatus("speaking");
            player.begin(onSpeechEnd); // chaque phrase est jouée dès qu'elle arrive
          }
          if (ev.audio_b64) player.push(ev.audio_b64);
        } else if (ev.type === "audio_end") {
          if (speaking) player.end();
          else if (turn.current === mine) {
            setStatus("idle");
            toast("Réponse sans voix", { description: "Ouvre la transcription pour lire la réponse de Causette." });
          }
        } else if (ev.type === "pronunciation") {
          patch(userIdx, { pronunciation: ev.pronunciation });
          notifyPronunciation(ev.pronunciation, notified);
          notified += ev.pronunciation.length;
          if (panel !== "transcript") setUnseen((n) => n + ev.pronunciation.length);
        }
      }
      if (speaking) player.end(); // au cas où « audio_end » manquerait : la voix finit quand même
      else if (missionEnd.current) {
        // réponse sans voix : le score tout de suite
        missionEnd.current = false;
        openMissionEnd(header.onSummary);
      }
    } catch (e) {
      if (speaking) player.end();
      if (replyDone) return; // la réponse est là ; seuls les mots à reprononcer manquent
      player.stop();
      if (added) setMessages((m) => m.slice(0, userIdx)); // tour incomplet : retiré de la conversation
      setStatus("idle");
      if (isAbort(e)) toast("Envoi annulé", { description: "Appuie sur le micro pour recommencer." });
      else toast.error("Causette n'a pas pu répondre", { description: e instanceof Error ? e.message : undefined });
    } finally {
      clearTimeout(slowTimer);
      request.current = null;
      setSlow(false);
    }
  }

  /** Chaque correction arrive en notification, puis reste consultable dans le panneau. */
  function notifyCorrections(list: Correction[], offset: number) {
    list.forEach((c, i) => {
      setTimeout(() => {
        toast(
          <span className="flex flex-wrap items-center gap-x-1.5">
            <span className="wrong text-muted">{c.original}</span>
            <span aria-hidden className="text-accent">→</span>
            <span className="sr-only">devient</span>
            <span className="mark font-semibold">{c.corrected}</span>
          </span>,
          { description: c.explanation, icon: <Sparkles className="size-4 text-accent-strong" />, duration: 8000 },
        );
      }, (offset + i) * 600);
    });
  }

  /** Mots mal prononcés : notification avec un bouton pour entendre la bonne prononciation. */
  function notifyPronunciation(list: Pronunciation[], offset: number) {
    list.forEach((p, i) => {
      setTimeout(() => {
        toast(
          <span className="flex flex-wrap items-baseline gap-x-1.5">
            <span className="text-xs font-bold uppercase tracking-wide text-primary-strong">Prononciation</span>
            <span className="mark font-semibold">{p.word}</span>
            {p.phonetic && <span className="text-muted">/{p.phonetic.replace(/^\/|\/$/g, "")}/</span>}
          </span>,
          {
            description: p.tip || "Ce mot n'a pas été bien compris : écoute la bonne prononciation.",
            icon: <Volume2 className="size-4 text-primary" />,
            duration: 9000,
            action: {
              label: "Écouter",
              onClick: () => (p.correct_audio_b64 ? playClip(p.correct_audio_b64) : speakWithBrowser(p.word, settings.target_lang)),
            },
          },
        );
      }, (offset + i) * 600);
    });
  }

  function onMic() {
    if (status === "recording") stopAndSend();
    else if (status !== "thinking") startRecording();
  }

  function openPanel(p: Exclude<Panel, null>, open: boolean) {
    setPanel(open ? p : null);
    if (open && p === "transcript") setUnseen(0);
    if (open && p === "help") helpedAt.current = messages.length; // compté dans le score de la mission
  }

  const canReplay = !!lastReply && (status === "idle" || status === "speaking");

  return (
    <>
      <Header
        {...header}
        corrections={countCorrections(messages)}
        onCorrections={() => {
          setRecapOpen(true);
          setUnseen(0); // vues dans le récapitulatif
        }}
      />
      {/* Tout tient dans la hauteur de l'écran : seule l'orbe change de taille selon la place restante */}
      <main className="relative flex min-h-0 flex-1 flex-col items-center gap-3 overflow-hidden px-4 pb-[max(1rem,calc(env(safe-area-inset-bottom)+0.5rem))] pt-3 sm:gap-4 sm:pt-4">
        <h1 className="sr-only">Pratique orale avec Causette</h1>
        <MissionCard settings={settings} done={done} className="shrink-0" />
        <div className="flex min-h-0 w-full flex-1 flex-col items-center justify-center gap-4 sm:gap-6">
          <div className="flex max-h-80 min-h-24 w-full flex-1 items-center justify-center">
            <Orb state={orbState} level={status === "recording" ? micLevel : voiceLevel} />
          </div>
          <div className="flex shrink-0 flex-col items-center gap-3">
            {/* Zone annoncée par les lecteurs d'écran à chaque changement d'état */}
            <div role="status" className="min-h-14 sm:min-h-7">
              <AnimatePresence mode="wait">
                <motion.p
                  key={hint[status]}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6, transition: { duration: 0.12 } }}
                  className="headline max-w-xs text-center text-2xl text-ink sm:max-w-none"
                >
                  {hint[status]}
                </motion.p>
              </AnimatePresence>
            </div>
            {/* Même emplacement : « Annuler » pendant l'attente, sinon réécoute de la dernière réponse */}
            <div className="flex min-h-11 gap-2">
              {status === "thinking" ? (
                <button
                  type="button"
                  onClick={cancel}
                  className="btn btn-outline px-4 text-sm"
                >
                  <X className="size-4" />
                  Annuler
                </button>
              ) : (
                (
                  [
                    [1, "Réécouter", RotateCcw],
                    [SLOW, "Plus lentement", Snail],
                  ] as const
                ).map(([speed, label, Icon]) => (
                  <button
                    key={speed}
                    type="button"
                    onClick={() => replay(speed)}
                    disabled={!canReplay || replaying !== null}
                    className={`btn btn-outline px-4 text-sm ${
                      canReplay ? "" : "invisible"
                    }`}
                  >
                    {replaying === speed ? <Loader2 className="size-4 animate-spin" /> : <Icon className="size-4" />}
                    {label}
                  </button>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Barre du bas : Aide-moi · micro · transcription, côte à côte (plus de chevauchement sur petit écran) */}
        <div className="grid w-full max-w-sm shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-2">
          <div className="flex justify-start">
            <HelpButton
              open={panel === "help"}
              onOpenChange={(o) => openPanel("help", o)}
              settings={settings}
              messages={messages}
              disabled={status === "thinking"}
            />
          </div>
          <MicButton
            recording={status === "recording"}
            busy={status === "thinking"}
            analyser={recorder.analyser}
            level={micLevel}
            onClick={onMic}
          />
          <div className="flex justify-end">
            <TranscriptPanel
              open={panel === "transcript"}
              onOpenChange={(o) => openPanel("transcript", o)}
              messages={messages}
              lang={settings.target_lang}
              nativeLang={settings.native_lang}
              unseen={unseen}
              translating={translating}
              onTranslate={translateMissing}
            />
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={handsFree}
          onClick={toggleHandsFree}
          title="L'enregistrement s'arrête tout seul quand tu te tais"
          className="-mt-1 flex min-h-11 shrink-0 items-center gap-2.5 rounded-lg px-3 text-sm font-semibold text-ink transition hover:bg-panel"
        >
          <span
            aria-hidden
            className={`relative h-6 w-10 shrink-0 rounded-full transition-colors ${handsFree ? "bg-primary" : "bg-line-strong"}`}
          >
            <span className={`absolute left-0.5 top-0.5 size-5 rounded-full bg-white shadow transition-transform ${handsFree ? "translate-x-4" : ""}`} />
          </span>
          Mains libres
        </button>
        <SummaryDialog
          open={summaryOpen}
          onClose={onCloseSummary}
          onNewConversation={onNewConversation}
          onSwitchScenario={onSwitchScenario}
          messages={messages}
          settings={settings}
          mode="speaking"
        />
        <CorrectionsDialog open={recapOpen} onClose={() => setRecapOpen(false)} messages={messages} lang={settings.target_lang} />
      </main>
    </>
  );
}
