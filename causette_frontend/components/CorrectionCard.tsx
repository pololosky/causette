import type { Correction } from "@/lib/api";

export default function CorrectionCard({ c }: { c: Correction }) {
  return (
    <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-700 dark:bg-amber-950">
      <p>
        <span className="text-red-600 line-through">{c.original}</span>
        {" → "}
        <span className="font-semibold text-green-700 dark:text-green-400">{c.corrected}</span>
      </p>
      <p className="mt-1 text-zinc-700 dark:text-zinc-300">{c.explanation}</p>
    </div>
  );
}
