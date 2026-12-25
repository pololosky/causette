"use client";
import { ArrowUp } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import MessageBubble, { Avatar } from "@/components/MessageBubble";
import SummaryDialog from "@/components/SummaryDialog";
import { LANG_LABELS, type Settings, streamChat } from "@/lib/api";
import { conversationKey, toHistory, usePersistentMessages } from "@/lib/conversation";
import { announceSteps, openMissionEnd } from "@/lib/mission";
import { missionDone, type ScenarioId } from "@/lib/scenarios";
import { greetingFor, startersFor } from "@/lib/settings";
import CorrectionsDialog from "@/components/CorrectionsDialog";
import { countCorrections } from "@/components/CorrectionsRecap";
import Header, { type HeaderProps } from "@/components/Header";
import MissionCard from "@/components/MissionCard";

function Composer({
  value,
  onChange,
  onSubmit,
  disabled,
  placeholder,
  autoFocus,
}: {
  value: string;
  onChange: (v: string) => void;
  onSubmit: () => void;
  disabled: boolean;
  placeholder: string;
  autoFocus?: boolean;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);

  // Focus automatique seulement avec souris/clavier : sur téléphone, il ouvrirait le clavier
  // tout de suite et cacherait les idées de premier message.
  useEffect(() => {
    if (autoFocus && window.matchMedia("(pointer: fine)").matches) ref.current?.focus();
  }, [autoFocus]);

  // Le champ grandit avec le texte (jusqu'à ~8 lignes)
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 220)}px`;
  }, [value]);

  const canSend = !disabled && value.trim().length > 0;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (canSend) onSubmit();
      }}
      className="card flex items-end gap-2 p-2 pl-5 transition focus-within:border-ink"
    >
      <textarea
        ref={ref}
        rows={1}
        value={value}
        aria-label={placeholder}
        enterKeyHint="send"
        maxLength={1000}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          // Entrée envoie, Maj+Entrée va à la ligne. Sur écran tactile, Entrée va à la ligne
          // (pas de touche Maj pratique) : on envoie avec le bouton.
          const touch = window.matchMedia("(pointer: coarse)").matches;
          if (e.key === "Enter" && !e.shiftKey && !touch && !e.nativeEvent.isComposing) {
            e.preventDefault();
            if (canSend) onSubmit();
          }
        }}
        className="max-h-55 min-h-11 flex-1 resize-none bg-transparent py-2.5 text-base text-ink outline-none placeholder:text-muted"
      />
      <button
        type="submit"
        disabled={!canSend}
        aria-label="Envoyer"
        className="grid size-11 shrink-0 place-items-center rounded-lg bg-ink text-on-ink transition hover:bg-ink-hover disabled:bg-line disabled:text-muted"
      >
        <ArrowUp className="size-5" />
      </button>
    </form>
  );
}

function TypingDots({ slow }: { slow: boolean }) {
  return (
    <div className="flex gap-3" role="status">
      <Avatar />
      <span className="sr-only">Causette écrit sa réponse…</span>
      <div aria-hidden className="card flex items-center gap-1 rounded-2xl rounded-tl-sm px-4 py-3">
        {[0, 1, 2].map((i) => (
          <motion.span
            key={i}
            className="size-2 rounded-full bg-primary"
            animate={{ opacity: [0.3, 1, 0.3], y: [0, -3, 0] }}
            transition={{ duration: 1, repeat: Infinity, delay: i * 0.15 }}
          />
        ))}
      </div>
      {slow && <p className="self-center text-sm text-muted">Encore un instant…</p>}
    </div>
  );
}

type SummaryProps = {
  summaryOpen: boolean;
  onCloseSummary: () => void;
  onNewConversation: () => void;
  onSwitchScenario: (id: ScenarioId) => void;
};

export default function WritingChat({
  settings,
  header,
  summaryOpen,
  onCloseSummary,
  onNewConversation,
  onSwitchScenario,
}: { settings: Settings; header: HeaderProps } & SummaryProps) {
  const greeting = greetingFor(settings);
  // Sans le message d'accueil ; sauvegardés dans le navigateur (survivent au rechargement)
  const [messages, setMessages] = usePersistentMessages(conversationKey("writing", settings));
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [slow, setSlow] = useState(false); // la réponse se fait attendre (premier appel, modèle de secours…)
  const bottom = useRef<HTMLDivElement>(null);
  const [recapOpen, setRecapOpen] = useState(false); // récapitulatif de toutes les corrections
  const [flash, setFlash] = useState<number | null>(null); // message retrouvé depuis le récapitulatif

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, busy]);

  const placeholder = `Écris en ${LANG_LABELS[settings.target_lang].inFrench}…`;
  const done = missionDone(messages); // étapes de la mission réussies (mise en situation)
  /** Depuis le récapitulatif : ferme la fenêtre, fait défiler jusqu'au message et le met en évidence. */
  function jumpTo(index: number) {
    setRecapOpen(false);
    onCloseSummary();
    document.getElementById(`msg-${index}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    setFlash(index);
    setTimeout(() => setFlash((f) => (f === index ? null : f)), 1800);
  }

  const headerBar = <Header {...header} corrections={countCorrections(messages)} onCorrections={() => setRecapOpen(true)} />;
  const dialogs = (
    <>
      <SummaryDialog
        open={summaryOpen}
        onClose={onCloseSummary}
        onNewConversation={onNewConversation}
          onSwitchScenario={onSwitchScenario}
        messages={[{ role: "assistant", content: greeting }, ...messages]}
        settings={settings}
        mode="writing"
        onJump={(i) => jumpTo(i - 1)} // le bilan compte le message d'accueil
      />
      <CorrectionsDialog open={recapOpen} onClose={() => setRecapOpen(false)} messages={messages} lang={settings.target_lang} onJump={jumpTo} />
    </>
  );

  async function send(text: string) {
    const content = text.trim();
    if (!content || busy) return;
    const history = toHistory([{ role: "assistant", content: greeting }, ...messages]);
    const idx = messages.length;
    setMessages((m) => [...m, { role: "user", content }]);
    setInput("");
    setBusy(true);
    const slowTimer = setTimeout(() => setSlow(true), 10_000);
    let reply = "";
    let finished = false; // la mission vient d'être accomplie : l'écran de fin s'ouvre ensuite
    try {
      // La réponse s'affiche pendant qu'elle s'écrit ; les corrections arrivent juste après
      for await (const ev of streamChat(settings, content, history, done)) {
        if (ev.type === "reply_delta" || ev.type === "reply") {
          const first = !reply;
          reply = ev.type === "reply" ? ev.text : reply + ev.text;
          if (first) clearTimeout(slowTimer);
          setMessages((m) => [...m.slice(0, idx + 1), { role: "assistant", content: reply }]);
        } else if (ev.type === "corrections") {
          setMessages((m) => m.map((x, j) => (j === idx ? { ...x, corrections: ev.corrections } : x)));
        } else if (ev.type === "mission") {
          setMessages((m) => m.map((x, j) => (j === idx + 1 ? { ...x, mission: ev.done } : x)));
          finished = announceSteps(settings.scenario, done, ev.done);
        }
      }
      if (!reply) throw new Error("Réponse vide");
      // Le temps de lire la dernière réplique (Causette conclut la scène), puis le score
      if (finished) setTimeout(() => openMissionEnd(header.onSummary), 2000);
    } catch (e) {
      setMessages((m) => m.slice(0, idx)); // on retire le message non traité…
      setInput(content); // …et on le remet dans le champ pour réessayer
      toast.error("Causette n'a pas pu répondre", { description: e instanceof Error ? e.message : undefined });
    } finally {
      clearTimeout(slowTimer);
      setSlow(false);
      setBusy(false);
    }
  }

  // Écran d'accueil : champ central, comme les assistants IA
  if (messages.length === 0) {
    return (
      <>
        {headerBar}
        <main className="flex min-h-0 flex-1 flex-col items-center justify-center overflow-y-auto px-4 py-6 pb-[max(3rem,env(safe-area-inset-bottom))] sm:pb-16">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="w-full max-w-2xl text-center"
          >
            <MissionCard settings={settings} done={done} className="mx-auto mb-6" />
            <h1 className="headline text-balance text-3xl text-ink sm:text-4xl">{greeting}</h1>
            <p className="mt-3 text-muted">
              Écris en {LANG_LABELS[settings.target_lang].inFrench} : Causette te répond et corrige tes erreurs.
            </p>
            <div className="mt-8 text-left">
              <Composer value={input} onChange={setInput} onSubmit={() => send(input)} disabled={busy} placeholder={placeholder} autoFocus />
            </div>
            <div className="mt-5 flex flex-wrap justify-center gap-2.5">
              {startersFor(settings).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setInput(s)}
                  className="min-h-11 rounded-full border border-line bg-card px-4 text-sm font-medium text-ink transition hover:border-line-strong"
                >
                  {s}
                </button>
              ))}
            </div>
          </motion.div>
        </main>
        {dialogs}
      </>
    );
  }

  return (
    <>
      {headerBar}
      <main className="flex min-h-0 flex-1 flex-col">
        <h1 className="sr-only">Conversation écrite avec Causette</h1>
        {/* relative : les textes pour lecteurs d'écran (sr-only, en position absolue) restent dans la liste
            au lieu d'allonger la page, qui défilait alors avec l'en-tête */}
        <div className="relative min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 pb-6 pt-4">
            <MissionCard settings={settings} done={done} className="mx-auto" />
            <MessageBubble msg={{ role: "assistant", content: greeting }} />
            <AnimatePresence initial={false}>
              {messages.map((m, i) => (
                <motion.div
                  key={i}
                  id={`msg-${i}`}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`rounded-2xl transition-shadow duration-500 ${flash === i ? "ring-4 ring-marker ring-offset-8 ring-offset-paper" : ""}`}
                >
                  <MessageBubble msg={m} />
                </motion.div>
              ))}
            </AnimatePresence>
            {busy && messages.at(-1)?.role === "user" && <TypingDots slow={slow} />}
            <div ref={bottom} />
          </div>
        </div>
        <div className="shrink-0 bg-linear-to-t from-paper via-paper to-paper/0 px-4 pb-[max(1.25rem,calc(env(safe-area-inset-bottom)+0.5rem))] pt-3">
          <div className="mx-auto w-full max-w-3xl">
            <Composer value={input} onChange={setInput} onSubmit={() => send(input)} disabled={busy} placeholder={placeholder} autoFocus />
            <p className="mt-2 text-center text-xs text-muted pointer-coarse:hidden">Entrée pour envoyer · Maj + Entrée pour aller à la ligne</p>
          </div>
        </div>
      </main>
      {dialogs}
    </>
  );
}
