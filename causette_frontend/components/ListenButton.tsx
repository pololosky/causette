"use client";
import { Loader2, Volume2 } from "lucide-react";
import { useState } from "react";
import { type Lang, speak } from "@/lib/api";
import { playClip, speakWithBrowser } from "@/lib/audio";

/** Bouton rond (44 px) qui fait dire un texte par Causette ; voix du navigateur si le back ne répond pas. */
export default function ListenButton({ text, lang, label }: { text: string; lang: Lang; label?: string }) {
  const [playing, setPlaying] = useState(false);

  async function listen() {
    setPlaying(true);
    try {
      await playClip(await speak(text, lang));
    } catch {
      await speakWithBrowser(text, lang);
    } finally {
      setPlaying(false);
    }
  }

  return (
    <button
      type="button"
      onClick={listen}
      disabled={playing}
      aria-label={label ?? `Écouter « ${text} »`}
      className="grid size-11 shrink-0 place-items-center rounded-full border border-line bg-card text-primary-strong transition hover:border-line-strong disabled:opacity-60"
    >
      {playing ? <Loader2 className="size-5 animate-spin" /> : <Volume2 className="size-5" />}
    </button>
  );
}
