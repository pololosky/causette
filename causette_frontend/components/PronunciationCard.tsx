"use client";
import { Loader2, Play, Volume2 } from "lucide-react";
import { useState } from "react";
import type { Lang, Pronunciation } from "@/lib/api";
import { playClip, speakWithBrowser } from "@/lib/audio";

function PlayButton({ label, onPlay, primary }: { label: string; onPlay: () => Promise<void>; primary?: boolean }) {
  const [playing, setPlaying] = useState(false);
  return (
    <button
      type="button"
      disabled={playing}
      onClick={async () => {
        setPlaying(true);
        try {
          await onPlay();
        } finally {
          setPlaying(false);
        }
      }}
      className={`btn px-4 text-sm ${primary ? "btn-dark" : "btn-outline"}`}
    >
      {playing ? <Loader2 className="size-4 animate-spin" /> : primary ? <Volume2 className="size-4" /> : <Play className="size-4" />}
      {label}
    </button>
  );
}

/** Mot mal prononcé : astuce + rejouer sa propre prononciation et la bonne. */
export default function PronunciationCard({ p, lang }: { p: Pronunciation; lang: Lang }) {
  return (
    <div className="card border-l-[3px] border-l-primary px-3.5 py-2.5 text-sm">
      <div className="flex flex-wrap items-baseline gap-x-2">
        <span className="text-xs font-bold uppercase tracking-wide text-primary-strong">Prononciation</span>
        <span className="mark text-base font-semibold">{p.word}</span>
        {p.phonetic && <span className="text-muted">/{p.phonetic.replace(/^\/|\/$/g, "")}/</span>}
      </div>
      {p.heard && p.heard.toLowerCase() !== p.word.toLowerCase() && (
        <p className="mt-0.5 text-xs text-muted">
          Compris : <span className="italic">« {p.heard} »</span>
        </p>
      )}
      {p.tip && <p className="mt-1 leading-relaxed text-muted">{p.tip}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        <PlayButton
          primary
          label="Bonne prononciation"
          onPlay={() => (p.correct_audio_b64 ? playClip(p.correct_audio_b64) : speakWithBrowser(p.word, lang))}
        />
        {p.user_audio_b64 && <PlayButton label="Ma prononciation" onPlay={() => playClip(p.user_audio_b64!)} />}
      </div>
    </div>
  );
}
