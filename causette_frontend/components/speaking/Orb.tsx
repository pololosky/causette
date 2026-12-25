"use client";
import { type MotionValue, motion, useSpring, useTransform } from "motion/react";
import type { CSSProperties } from "react";

export type OrbState = "idle" | "listening" | "thinking" | "speaking";

// Vitesse de rotation des reflets selon l'état (plus c'est court, plus ça tourne vite)
const SPEED: Record<OrbState, string> = { idle: "16s", listening: "10s", thinking: "3s", speaking: "6s" };

/**
 * Orbe « Atelier » : un disque bleu Causette, sobre, avec des reflets doux qui tournent, posé
 * dans un anneau à filet fin. Il grossit et son halo s'étend selon `level` (volume 0–1 de la
 * voix de Causette, ou du micro quand on écoute).
 *
 * Légère pour les téléphones modestes : pas de filtre flou, seules transform et opacity sont
 * animées (rotation coupée si l'utilisateur réduit les animations). Purement décorative :
 * l'état est annoncé par le texte d'aide.
 */
export default function Orb({ state, level }: { state: OrbState; level: MotionValue<number> }) {
  const smooth = useSpring(level, { stiffness: 260, damping: 20, mass: 0.5 });
  const scale = useTransform(smooth, [0, 1], [1, 1.2]);
  const glowScale = useTransform(smooth, [0, 1], [0.95, 1.4]);
  const glowOpacity = useTransform(smooth, [0, 1], [0.5, 1]);

  return (
    <div
      aria-hidden
      // Taille donnée par la place disponible (hauteur du parent), 240 px max sur mobile, 288 px sur PC
      className="relative grid aspect-square h-full max-h-60 place-items-center sm:max-h-72"
      style={{ "--orb-speed": SPEED[state] } as CSSProperties}
    >
      {/* Halo bleuté, qui s'étend avec la voix */}
      <motion.div
        style={{
          scale: glowScale,
          opacity: glowOpacity,
          background: "radial-gradient(circle, rgb(47 91 234 / 0.28) 0%, rgb(47 91 234 / 0.1) 45%, transparent 70%)",
        }}
        className="absolute -inset-8 rounded-full"
      />
      {/* Anneau à filet fin, comme les cartes */}
      <div className="absolute inset-[3%] rounded-full border border-line bg-card/60" />
      {/* Respiration lente quand Causette réfléchit ou attend */}
      <motion.div
        className="relative size-[82%]"
        animate={state === "thinking" ? { scale: [0.93, 1, 0.93] } : state === "idle" ? { scale: [0.97, 1, 0.97] } : { scale: 1 }}
        transition={{ duration: state === "thinking" ? 1.4 : 4, repeat: Infinity, ease: "easeInOut" }}
      >
        <motion.div
          style={{ scale, background: "linear-gradient(145deg, #4a74ff 0%, #2f5bea 55%, #1f44c4 100%)" }}
          className="relative size-full overflow-hidden rounded-full shadow-[0_12px_32px_rgb(47_91_234/0.2)]"
        >
          {/* Taches de lumière décentrées : en tournant, elles glissent autour du disque (pas de point pincé au centre) */}
          <div
            className="orb-layer absolute inset-0"
            style={{ background: "radial-gradient(circle at 28% 30%, rgb(255 255 255 / 0.35) 0%, transparent 42%)" }}
          />
          <div
            className="orb-layer-reverse absolute inset-0"
            style={{ background: "radial-gradient(circle at 72% 74%, rgb(140 168 255 / 0.55) 0%, transparent 45%)" }}
          />
          {/* Reflet fixe en haut à gauche, pour l'effet de sphère */}
          <div
            className="absolute left-[14%] top-[10%] size-[42%] rounded-full"
            style={{ background: "radial-gradient(circle, rgb(255 255 255 / 0.4) 0%, transparent 65%)" }}
          />
        </motion.div>
      </motion.div>
    </div>
  );
}
