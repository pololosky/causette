import type { Correction } from "@/lib/api";

export default function CorrectionCard({ c }: { c: Correction }) {
  return (
    <div className="card border-l-[3px] border-l-accent px-3.5 py-2.5 text-sm">
      <p className="flex flex-wrap items-center gap-x-1.5">
        {/* Le mot fautif reste lisible (contraste 7:1, barré d'un trait corail) : l'apprenant doit pouvoir relire son erreur */}
        <span className="wrong text-muted">{c.original}</span>
        <span aria-hidden className="text-accent">
          →
        </span>
        <span className="sr-only">devient</span>
        <span className="mark font-semibold">{c.corrected}</span>
      </p>
      <p className="mt-1 leading-relaxed text-muted">{c.explanation}</p>
    </div>
  );
}
