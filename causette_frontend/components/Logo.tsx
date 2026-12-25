import Link from "next/link";
import AppIcon from "./AppIcon";

export default function Logo() {
  return (
    <Link href="/" className="flex min-h-11 items-center gap-2 text-ink" aria-label="Causette, accueil">
      <AppIcon className="size-8 rounded-lg" />
      {/* Masqué sous 400 px de large, pour que l'en-tête (boutons) tienne sur une ligne */}
      <span aria-hidden className="hidden text-xl font-semibold tracking-[-0.03em] min-[400px]:inline">
        causette
      </span>
    </Link>
  );
}
