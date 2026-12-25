"use client";
import { Loader2, Mic, Square } from "lucide-react";
import { type MotionValue, motion, useSpring, useTransform } from "motion/react";
import { useEffect, useRef } from "react";

/** Barres qui vibrent selon les fréquences du micro, comme un mémo vocal. */
function LiveWaveform({ analyser }: { analyser: AnalyserNode | null }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = canvas.current;
    const g = cv?.getContext("2d");
    if (!cv || !g) return;
    const dpr = window.devicePixelRatio || 1;
    const { width, height } = cv.getBoundingClientRect();
    cv.width = width * dpr;
    cv.height = height * dpr;
    g.scale(dpr, dpr);

    const BARS = 32;
    const gap = 3;
    const barW = (width - gap * (BARS - 1)) / BARS;
    const data = analyser ? new Uint8Array(analyser.frequencyBinCount) : null;
    let raf = 0;

    const draw = () => {
      g.clearRect(0, 0, width, height);
      if (analyser && data) analyser.getByteFrequencyData(data);
      for (let i = 0; i < BARS; i++) {
        // Symétrique : les fréquences de la voix (graves/médiums) au centre
        const distance = Math.abs(i - (BARS - 1) / 2) / (BARS / 2);
        const bin = Math.floor(distance * (data ? data.length * 0.5 : 1));
        const v = data ? data[bin] / 255 : 0;
        const h = Math.max(4, v * height * (1 - distance * 0.4));
        g.fillStyle = `rgba(43, 89, 195, ${0.35 + v * 0.65})`; // bleu stylo (primary)
        g.beginPath();
        g.roundRect(i * (barW + gap), (height - h) / 2, barW, h, barW / 2);
        g.fill();
      }
      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [analyser]);

  return <canvas ref={canvas} className="h-12 w-60" aria-hidden />;
}

export default function MicButton({
  recording,
  busy,
  analyser,
  level,
  onClick,
}: {
  recording: boolean;
  busy: boolean;
  analyser: AnalyserNode | null;
  level: MotionValue<number>;
  onClick: () => void;
}) {
  const smooth = useSpring(level, { stiffness: 300, damping: 18 });
  const ring1 = useTransform(smooth, [0, 1], [1, 1.6]);
  const ring2 = useTransform(smooth, [0, 1], [1, 2.1]);

  return (
    <div className="relative flex flex-col items-center">
      {/* Au-dessus du micro, sans prendre de largeur : les boutons « Aide-moi » et « Transcription » tiennent à côté */}
      <div
        className={`pointer-events-none absolute bottom-full left-1/2 mb-5 -translate-x-1/2 transition-opacity ${
          recording ? "opacity-100" : "opacity-0"
        }`}
      >
        <LiveWaveform analyser={recording ? analyser : null} />
      </div>
      <div className="relative grid place-items-center">
        {recording && (
          <>
            <motion.span style={{ scale: ring2 }} className="absolute size-20 rounded-full bg-primary/10" />
            <motion.span style={{ scale: ring1 }} className="absolute size-20 rounded-full bg-primary/20" />
          </>
        )}
        <motion.button
          type="button"
          onClick={onClick}
          disabled={busy}
          whileTap={{ scale: 0.92 }}
          aria-label={recording ? "Arrêter l'enregistrement" : "Parler"}
          className={`relative grid size-20 place-items-center rounded-full shadow-[0_8px_20px_rgb(47_91_234/0.22)] transition-colors disabled:cursor-not-allowed ${
            recording
              ? "border-2 border-primary bg-card text-primary-strong"
              : "bg-primary text-white hover:brightness-110 disabled:bg-primary-muted disabled:shadow-none"
          }`}
        >
          {busy ? (
            <Loader2 className="size-7 animate-spin" />
          ) : recording ? (
            <Square className="size-6 fill-current" />
          ) : (
            <Mic className="size-8" />
          )}
        </motion.button>
      </div>
    </div>
  );
}
