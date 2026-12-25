import { CornerDownRight } from "lucide-react";
import CorrectionCard from "@/components/CorrectionCard";
import type { ChatMessage } from "@/components/MessageBubble";
import PronunciationCard from "@/components/PronunciationCard";
import type { Lang } from "@/lib/api";

const itemsOf = (m: ChatMessage) => (m.corrections?.length ?? 0) + (m.pronunciation?.length ?? 0);

/** Nombre de corrections (fautes + mots mal prononcés) dans la conversation. */
export function countCorrections(messages: ChatMessage[]): number {
  return messages.reduce((n, m) => n + (m.role === "user" ? itemsOf(m) : 0), 0);
}

/**
 * Toutes les corrections de la conversation, message par message : la phrase de l'apprenant,
 * puis ses corrections (et, à l'oral, les mots mal prononcés). `onJump` (mode écrit) reçoit
 * l'indice du message dans `messages` pour le retrouver dans la conversation.
 */
export default function CorrectionsRecap({
  messages,
  lang,
  onJump,
}: {
  messages: ChatMessage[];
  lang: Lang; // langue pratiquée
  onJump?: (index: number) => void;
}) {
  const items = messages.map((m, index) => ({ m, index })).filter(({ m }) => m.role === "user" && itemsOf(m) > 0);
  if (items.length === 0) {
    return <p className="py-8 text-center text-sm text-muted">Aucune correction pour l&apos;instant. Bravo !</p>;
  }
  const total = items.reduce((n, { m }) => n + itemsOf(m), 0);
  const sent = messages.filter((m) => m.role === "user").length;

  return (
    <div>
      <p className="mb-4 text-sm text-muted">
        {total} correction{total > 1 ? "s" : ""} dans {items.length} message{items.length > 1 ? "s" : ""} sur {sent}
      </p>
      <ol className="flex flex-col gap-6">
        {items.map(({ m, index }) => (
          <li key={index} className="flex flex-col gap-2.5">
            <div className="flex items-start justify-between gap-2">
              <p className="pt-0.5 text-sm italic text-muted" lang={lang}>
                « {m.content} »
              </p>
              {onJump && (
                <button
                  type="button"
                  onClick={() => onJump(index)}
                  aria-label={`Voir « ${m.content.slice(0, 40)}${m.content.length > 40 ? "…" : ""} » dans la conversation`}
                  title="Voir dans la conversation"
                  className="-mr-2 -mt-2.5 grid size-11 shrink-0 place-items-center rounded-full text-primary-strong hover:bg-panel"
                >
                  <CornerDownRight className="size-4" />
                </button>
              )}
            </div>
            {m.corrections?.map((c, j) => (
              <CorrectionCard key={j} c={c} />
            ))}
            {m.pronunciation?.map((p, j) => (
              <PronunciationCard key={`p${j}`} p={p} lang={lang} />
            ))}
          </li>
        ))}
      </ol>
    </div>
  );
}
