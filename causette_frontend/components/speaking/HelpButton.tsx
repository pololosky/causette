"use client";
import { Lightbulb, Loader2, Volume2, X } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import type { ChatMessage } from "@/components/MessageBubble";
import { isAbort, type Settings, type Suggestion, speak, suggestReplies } from "@/lib/api";
import { playClip, speakWithBrowser } from "@/lib/audio";
import { toHistory } from "@/lib/conversation";
import FloatingSheet, { SheetTrigger } from "./FloatingSheet";

/** Bouton « Aide-moi » : 3 idées de réponse au dernier message de Causette, à lire ou écouter. */
export default function HelpButton({
  open,
  onOpenChange,
  settings,
  messages,
  disabled,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void; // un seul panneau ouvert à la fois (géré par SpeakingRoom)
  settings: Settings;
  messages: ChatMessage[];
  disabled?: boolean; // pendant que Causette réfléchit
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const [loading, setLoading] = useState(false);
  // Idées valables pour un état précis de la conversation : périmées dès qu'un message arrive
  const [ideas, setIdeas] = useState<{ forLength: number; items: Suggestion[] } | null>(null);
  const [playing, setPlaying] = useState<number | null>(null);
  const fresh = ideas?.forLength === messages.length;

  async function toggle() {
    if (open && fresh) return onOpenChange(false);
    if (fresh) return onOpenChange(true);
    setLoading(true);
    try {
      const length = messages.length;
      setIdeas({ forLength: length, items: await suggestReplies(settings, toHistory(messages)) });
      onOpenChange(true);
    } catch (e) {
      if (!isAbort(e)) toast.error("Pas d'idée pour le moment", { description: e instanceof Error ? e.message : undefined });
    } finally {
      setLoading(false);
    }
  }

  async function listen(i: number, text: string) {
    setPlaying(i);
    try {
      await playClip(await speak(text, settings.target_lang));
    } catch {
      await speakWithBrowser(text, settings.target_lang);
    } finally {
      setPlaying(null);
    }
  }

  return (
    <>
      <FloatingSheet
        open={open && fresh}
        onClose={() => onOpenChange(false)}
        label="Idées de réponse"
        side="left"
        triggerRef={trigger}
        backdrop={false}
        className="w-[min(calc(100vw-1.5rem),360px)] p-4"
      >
        <>
            <div className="-mr-2 -mt-2 mb-2 flex items-center justify-between">
              <p className="text-sm font-semibold text-ink">Tu pourrais dire…</p>
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                aria-label="Fermer les idées"
                className="grid size-11 place-items-center rounded-full text-muted hover:bg-panel hover:text-ink"
              >
                <X className="size-5" />
              </button>
            </div>
            <ul className="flex flex-col gap-2.5">
              {ideas?.items.map((s, i) => (
                <li key={i} className="flex items-center gap-3 rounded-xl bg-paper py-2 pl-3 pr-2">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-ink">{s.text}</p>
                    {s.translation && <p className="text-sm text-muted">{s.translation}</p>}
                  </div>
                  <button
                    type="button"
                    onClick={() => listen(i, s.text)}
                    disabled={playing !== null}
                    aria-label={`Écouter « ${s.text} »`}
                    className="grid size-11 shrink-0 place-items-center rounded-full border border-line bg-card text-primary-strong transition hover:border-line-strong disabled:opacity-60"
                  >
                    {playing === i ? <Loader2 className="size-5 animate-spin" /> : <Volume2 className="size-5" />}
                  </button>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-muted">Lis une idée à voix haute, ou dis-la avec tes mots.</p>
        </>
      </FloatingSheet>

      <SheetTrigger
        ref={trigger}
        icon={loading ? <Loader2 className="size-6 animate-spin" /> : <Lightbulb className="size-6" />}
        label="Aide-moi"
        ariaLabel={loading ? "Aide-moi : recherche d'idées…" : "Aide-moi : idées de réponse"}
        expanded={open && fresh}
        disabled={disabled || loading}
        onClick={toggle}
      />
    </>
  );
}
