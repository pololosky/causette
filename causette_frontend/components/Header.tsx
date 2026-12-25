import { AudioLines, ClipboardCheck, ListChecks, PenLine, RotateCcw } from "lucide-react";
import Link from "next/link";
import { LANG_LABELS, type Mode, type Settings } from "@/lib/api";
import Logo from "./Logo";
import ThemeToggle from "./ThemeToggle";
import { getScenario } from "@/lib/scenarios";

// Zones tactiles de 44 px minimum ; sur mobile les boutons n'affichent que l'icône,
// leur nom (aria-label) reste lu par les lecteurs d'écran.
const ITEM = "flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-semibold transition";
// Boutons discrets : fond beige au survol
const PLAIN = `${ITEM} text-ink hover:bg-panel`;
// Bouton secondaire à filet (le seul mis en avant dans l'en-tête)
const OUTLINE = `${ITEM} border border-line-strong bg-card text-ink hover:border-ink`;

/** Ce que PracticeFlow fournit à l'en-tête ; chaque mode ajoute le nombre de corrections. */
export type HeaderProps = {
  mode: Mode;
  settings: Settings;
  onChangeSettings: () => void;
  onNewConversation: () => void;
  onSummary: () => void; // bilan de fin de conversation
};

export default function Header({
  mode,
  settings,
  onChangeSettings,
  onNewConversation,
  onSummary,
  corrections,
  onCorrections,
}: HeaderProps & {
  corrections: number; // fautes + mots mal prononcés depuis le début
  onCorrections: () => void; // récapitulatif de toutes les corrections
}) {
  const other = mode === "writing"
    ? { href: "/speaking", label: "Passer à l'oral", Icon: AudioLines }
    : { href: "/writing", label: "Passer à l'écrit", Icon: PenLine };
  const level = `${LANG_LABELS[settings.native_lang].inFrench} vers ${LANG_LABELS[settings.target_lang].inFrench}, niveau ${settings.level}`;

  return (
    <header className="flex items-center justify-between gap-2 border-b border-line px-3 py-2 sm:px-6">
      <Logo />
      <div className="flex items-center gap-1 sm:gap-2">
        <button
          type="button"
          onClick={onCorrections}
          aria-label={`Toutes les corrections : ${corrections}`}
          title="Voir toutes les corrections de la conversation"
          aria-haspopup="dialog"
          className={`${PLAIN} relative`}
        >
          <ListChecks className="size-5 sm:size-4" />
          <span className="hidden sm:inline">Corrections</span>
          {corrections > 0 && (
            <span
              aria-hidden
              className="absolute right-0.5 top-0.5 grid h-4.5 min-w-4.5 place-items-center rounded-full bg-accent px-1 text-[11px] font-bold leading-none text-white sm:static sm:h-5 sm:min-w-5 sm:text-xs"
            >
              {corrections > 99 ? "99+" : corrections}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={onSummary}
          aria-label="Bilan de la conversation"
          title="Terminer et voir le bilan"
          aria-haspopup="dialog"
          className={OUTLINE}
        >
          <ClipboardCheck className="size-5 sm:size-4" />
          <span className="hidden sm:inline">Bilan</span>
        </button>
        <button
          type="button"
          onClick={onNewConversation}
          aria-label="Nouvelle conversation"
          title="Effacer la conversation et recommencer"
          className={PLAIN}
        >
          <RotateCcw className="size-5 sm:size-4" />
          <span className="hidden sm:inline">Nouvelle conversation</span>
        </button>
        <span aria-hidden className="mx-1 hidden h-6 w-px bg-line sm:block" />
        <button
          type="button"
          onClick={onChangeSettings}
          aria-label={`Réglages : ${level}${settings.scenario && settings.scenario !== "free" ? `, ${getScenario(settings.scenario).title}` : ""}. Changer de langue, de niveau ou de situation`}
          title="Changer de langue ou de niveau"
          className={`${PLAIN} font-medium tabular-nums text-muted hover:text-ink`}
        >
          {settings.native_lang.toUpperCase()} → {settings.target_lang.toUpperCase()} · {settings.level}
        </button>
        <ThemeToggle className="hidden sm:grid" />
        <Link href={other.href} aria-label={other.label} title={other.label} className={PLAIN}>
          <other.Icon className="size-5 sm:size-4" />
          <span className="hidden sm:inline">{other.label}</span>
        </Link>
      </div>
    </header>
  );
}
