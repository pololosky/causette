"use client";
import { MotionConfig } from "motion/react";
import type { ReactNode } from "react";

/**
 * Réglages communs côté navigateur. `reducedMotion="user"` : si le système demande de
 * réduire les animations, motion coupe les déplacements et les changements de taille
 * (les fondus restent), pour toute l'app.
 */
export default function Providers({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
