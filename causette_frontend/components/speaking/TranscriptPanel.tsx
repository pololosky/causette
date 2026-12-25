"use client";
import { Languages, Loader2, MessagesSquare, Volume2, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import CorrectionsRecap, { countCorrections } from "@/components/CorrectionsRecap";
import MessageBubble, { type ChatMessage } from "@/components/MessageBubble";
import { LANG_LABELS, type Lang, lookupWord, speak, type WordInfo } from "@/lib/api";
import { playClip, speakWithBrowser } from "@/lib/audio";
import FloatingSheet, { SheetTrigger } from "./FloatingSheet";

type Tab = "transcript" | "corrections";
type WordState = { word: string; sentence: string; info?: WordInfo; failed?: boolean };

/** Bouton du bas + panneau : transcription de la conversation et historique des corrections. */
export default function TranscriptPanel({
  open,
  onOpenChange,
  messages,
  lang,
  nativeLang,
  unseen,
  translating,
  onTranslate,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void; // un seul panneau ouvert à la fois (géré par SpeakingRoom)
  messages: ChatMessage[];
  lang: Lang; // langue pratiquée (pour la prononciation de secours)
  nativeLang: Lang; // langue de la traduction
  unseen: number; // corrections arrivées depuis la dernière ouverture
  translating: boolean;
  onTranslate: () => Promise<boolean>; // traduit les messages qui n'ont pas encore de traduction
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const [tab, setTab] = useState<Tab>("transcript");
  // La transcription s'affiche d'abord dans la langue pratiquée ; la traduction est un choix
  const [translated, setTranslated] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);
  const missing = messages.some((m) => m.translation === undefined);
  // Mot touché dans la transcription : traduction dans le sens de la phrase (gardée en mémoire)
  const [word, setWord] = useState<WordState | null>(null);
  const [listening, setListening] = useState(false);
  const wordCache = useRef(new Map<string, WordInfo>());

  async function showWord(w: string, sentence: string) {
    const key = `${w.toLowerCase()}|${sentence}`;
    const known = wordCache.current.get(key);
    setWord({ word: w, sentence, info: known });
    if (known) return;
    try {
      const info = await lookupWord(w, sentence, lang, nativeLang);
      wordCache.current.set(key, info);
      setWord((cur) => (cur?.word === w && cur.sentence === sentence ? { ...cur, info } : cur));
    } catch {
      setWord((cur) => (cur?.word === w && cur.sentence === sentence ? { ...cur, failed: true } : cur));
    }
  }

  async function listen(w: string) {
    setListening(true);
    try {
      await playClip(await speak(w, lang));
    } catch {
      await speakWithBrowser(w, lang); // back injoignable : voix du navigateur
    } finally {
      setListening(false);
    }
  }

  // En mode traduit, les nouveaux messages sont traduits dès que le panneau est ouvert
  useEffect(() => {
    if (open && translated && missing && !translating) {
      onTranslate().then((ok) => ok || setTranslated(false));
    }
  }, [open, translated, missing, translating, onTranslate]);

  const correctionCount = countCorrections(messages);

  useEffect(() => {
    if (open) bottom.current?.scrollIntoView({ block: "end" });
  }, [open, tab, messages]);

  const tabs = [
    ["transcript", "Discussion"],
    ["corrections", `Corrections${correctionCount ? ` (${correctionCount})` : ""}`],
  ] as const;

  return (
    <>
      <FloatingSheet
        open={open}
        onClose={() => onOpenChange(false)}
        label="Transcription et corrections"
        side="right"
        triggerRef={trigger}
        className="flex h-[min(62dvh,560px)] w-[min(calc(100vw-1.5rem),400px)] flex-col"
      >
        <>
            <div className="flex items-center justify-between gap-2 border-b border-line py-2 pl-3 pr-1.5">
              <div role="tablist" aria-label="Contenu du panneau" className="flex gap-1 rounded-lg bg-paper p-1 text-sm">
                {tabs.map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={tab === id}
                    onClick={() => {
                      setTab(id);
                      setWord(null);
                    }}
                    className={`min-h-10 rounded-md px-3.5 font-semibold transition ${
                      tab === id ? "bg-card text-ink shadow-sm" : "text-muted hover:text-ink"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                aria-label="Fermer le panneau"
                className="grid size-11 place-items-center rounded-full text-muted hover:bg-panel hover:text-ink"
              >
                <X className="size-5" />
              </button>
            </div>

            {tab === "transcript" && (
              <div className="flex items-center justify-between gap-2 border-b border-line px-3 py-1.5 text-xs text-muted">
                <span>
                  {translated
                    ? `Traduit en ${LANG_LABELS[nativeLang].inFrench}`
                    : `En ${LANG_LABELS[lang].inFrench} · touche un mot pour le traduire`}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setTranslated(!translated);
                    setWord(null);
                  }}
                  aria-pressed={translated}
                  className={`btn shrink-0 px-3.5 text-sm ${translated ? "btn-dark" : "btn-outline"}`}
                >
                  {translating ? <Loader2 className="size-4 animate-spin" /> : <Languages className="size-4" />}
                  {translated ? `Voir en ${LANG_LABELS[lang].inFrench}` : "Traduire"}
                </button>
              </div>
            )}

            <div className="flex-1 overflow-y-auto px-4 py-4">
              {tab === "transcript" ? (
                <div className="flex flex-col gap-4">
                  {messages.map((m, i) => (
                    <MessageBubble key={i} msg={m} compact showCorrections={false} translated={translated} onWord={showWord} />
                  ))}
                </div>
              ) : (
                <CorrectionsRecap messages={messages} lang={lang} />
              )}
              <div ref={bottom} />
            </div>

            <AnimatePresence>
              {word && tab === "transcript" && (
                <motion.div
                  role="region"
                  aria-label={`Traduction de « ${word.word} »`}
                  aria-live="polite"
                  initial={{ opacity: 0, y: 24 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 16, transition: { duration: 0.15 } }}
                  transition={{ type: "spring", stiffness: 420, damping: 34 }}
                  className="card lifted absolute inset-x-3 bottom-3 p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="headline text-2xl text-ink">{word.word}</p>
                      {word.info ? (
                        <p className="font-semibold text-primary-strong">{word.info.translation}</p>
                      ) : word.failed ? (
                        <p className="text-sm text-muted">Traduction indisponible pour le moment.</p>
                      ) : (
                        <p className="flex items-center gap-1.5 text-sm text-muted">
                          <Loader2 className="size-3.5 animate-spin" /> Traduction…
                        </p>
                      )}
                    </div>
                    <div className="-mr-1.5 -mt-1.5 flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => listen(word.word)}
                        disabled={listening}
                        className="btn btn-outline px-3.5 text-sm"
                      >
                        {listening ? <Loader2 className="size-4 animate-spin" /> : <Volume2 className="size-4" />}
                        Écouter
                      </button>
                      <button
                        type="button"
                        onClick={() => setWord(null)}
                        aria-label="Fermer la traduction du mot"
                        className="grid size-11 place-items-center rounded-full text-muted hover:bg-panel hover:text-ink"
                      >
                        <X className="size-5" />
                      </button>
                    </div>
                  </div>
                  {word.info?.note && <p className="mt-2 text-sm text-muted">{word.info.note}</p>}
                </motion.div>
              )}
            </AnimatePresence>
        </>
      </FloatingSheet>

      <SheetTrigger
        ref={trigger}
        icon={open ? <X className="size-6" /> : <MessagesSquare className="size-6" />}
        label="Transcription"
        ariaLabel={`Transcription et corrections${unseen > 0 ? `, ${unseen} nouvelle${unseen > 1 ? "s" : ""} correction${unseen > 1 ? "s" : ""}` : ""}`}
        expanded={open}
        onClick={() => onOpenChange(!open)}
        badge={
          <AnimatePresence>
            {!open && unseen > 0 && (
              <motion.span
                key={unseen}
                aria-hidden
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                exit={{ scale: 0 }}
                className="absolute -right-0.5 -top-0.5 grid min-w-5 place-items-center rounded-full bg-accent px-1 text-[11px] font-bold leading-5 text-white ring-2 ring-card"
              >
                {unseen}
              </motion.span>
            )}
          </AnimatePresence>
        }
      />
    </>
  );
}
