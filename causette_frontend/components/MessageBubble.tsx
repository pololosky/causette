import type { MouseEvent } from "react";
import type { Correction, Pronunciation } from "@/lib/api";
import AppIcon from "./AppIcon";
import CorrectionCard from "./CorrectionCard";

export type ChatMessage = {
  role: "user" | "assistant";
  content: string;
  corrections?: Correction[];
  pronunciation?: Pronunciation[]; // mode oral
  translation?: string; // traduction dans la langue maternelle (mode oral, à la demande)
  mission?: string[]; // Causette : étapes de la mission réussies après ce tour (mise en situation)
  helped?: boolean; // apprenant : message dit après avoir demandé « Aide-moi » (mode oral)
};

/** Avatar de Causette : son icône (le visage qui parle). */
export function Avatar({ small }: { small?: boolean }) {
  return <AppIcon className={`shrink-0 ${small ? "size-6 rounded-md" : "size-8 rounded-lg"}`} />;
}

/**
 * Mots touchables, en texte simple (pas un bouton par mot) : un lecteur d'écran lit la phrase
 * normalement et la touche Tab ne s'arrête pas sur chaque mot. Un seul gestionnaire de clic sur
 * le paragraphe retrouve le mot touché. Au clavier, le bouton « Traduire » du panneau traduit tout.
 * La marge verticale (py-1) agrandit la zone à toucher sans décaler les lignes.
 */
function TappableText({ text, light }: { text: string; light?: boolean }) {
  return text.split(/(\p{L}[\p{L}\p{M}'’-]*)/u).map((part, i) =>
    i % 2 === 1 ? (
      <span
        key={i}
        data-word={part.replace(/['’-]+$/, "")}
        className={`cursor-pointer rounded-sm py-1 underline decoration-dotted decoration-1 underline-offset-4 transition ${
          light ? "decoration-on-ink/60 hover:bg-on-ink/20" : "decoration-muted/60 hover:bg-marker-soft"
        }`}
      >
        {part}
      </span>
    ) : (
      part
    ),
  );
}

/** Message de conversation : bulle noire pour l'utilisateur, carte blanche pour Causette. */
export default function MessageBubble({
  msg,
  compact,
  showCorrections = true,
  translated = false,
  onWord,
}: {
  msg: ChatMessage;
  compact?: boolean;
  showCorrections?: boolean;
  translated?: boolean; // affiche la traduction si elle existe
  onWord?: (word: string, sentence: string) => void; // mots touchables (texte original seulement)
}) {
  const showTranslation = translated && !!msg.translation;
  const text = showTranslation ? msg.translation! : msg.content;
  const tappable = !!onWord && !showTranslation;

  function onClick(e: MouseEvent<HTMLParagraphElement>) {
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-word]");
    if (el?.dataset.word) onWord?.(el.dataset.word, msg.content);
  }

  const body = (light?: boolean) => (tappable ? <TappableText text={text} light={light} /> : text);

  if (msg.role === "assistant") {
    return (
      <div className="flex gap-3">
        <Avatar small={compact} />
        <p
          onClick={tappable ? onClick : undefined}
          className={`card max-w-[85%] rounded-2xl rounded-tl-sm leading-relaxed text-ink ${compact ? "px-3.5 py-2 text-sm" : "px-4 py-2.5"}`}
        >
          <span className="sr-only">Causette : </span>
          {body()}
        </p>
      </div>
    );
  }
  return (
    <div className="flex flex-col items-end gap-2">
      <p
        onClick={tappable ? onClick : undefined}
        className={`max-w-[85%] rounded-2xl rounded-br-sm bg-ink leading-relaxed text-on-ink ${compact ? "px-3.5 py-2 text-sm" : "px-4 py-2.5"}`}
      >
        <span className="sr-only">Toi : </span>
        {body(true)}
      </p>
      {showCorrections && msg.corrections && msg.corrections.length > 0 && (
        <div className="mt-1 flex w-full max-w-[85%] flex-col gap-2.5">
          {msg.corrections.map((c, i) => (
            <CorrectionCard key={i} c={c} />
          ))}
        </div>
      )}
    </div>
  );
}
