"use client";
import { AnimatePresence, motion } from "motion/react";
import { type ReactNode, type RefObject, useEffect, useRef } from "react";

/**
 * Panneau flottant du mode oral (transcription, idées « Aide-moi »).
 * - Échap et le fond grisé (mobile) le ferment ;
 * - à l'ouverture, le focus clavier entre dans le panneau ; à la fermeture, il revient au bouton
 *   d'ouverture, sauf si l'utilisateur est déjà ailleurs (ex. il a appuyé sur le micro) ;
 * - placé au-dessus de la barre du bas (micro), en tenant compte de la barre d'accueil des iPhone.
 */
export default function FloatingSheet({
  open,
  onClose,
  label,
  side,
  triggerRef,
  className = "",
  backdrop = true,
  children,
}: {
  open: boolean;
  onClose: () => void;
  label: string; // nom du panneau pour les lecteurs d'écran
  side: "left" | "right";
  triggerRef: RefObject<HTMLButtonElement | null>;
  className?: string;
  backdrop?: boolean; // faux pour « Aide-moi » : le micro doit rester utilisable pendant qu'on lit les idées
  children: ReactNode;
}) {
  const panel = useRef<HTMLElement>(null);
  const wasOpen = useRef(false);

  // Dernière version de onClose, sans relancer les effets à chaque rendu (sinon le focus
  // reviendrait sur le panneau à chaque mise à jour et quitterait les boutons à l'intérieur).
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  // Ouverture : le focus entre dans le panneau. Fermeture : il revient au bouton d'ouverture
  // s'il était dans le panneau (bouton Fermer, Échap…) ; pas s'il est déjà sur le micro.
  useEffect(() => {
    if (open) {
      panel.current?.focus();
    } else if (wasOpen.current) {
      const active = document.activeElement;
      if (!active || active === document.body || panel.current?.contains(active)) triggerRef.current?.focus();
    }
    wasOpen.current = open;
  }, [open, triggerRef]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <AnimatePresence>
      {open && (
        <>
          {/* Fond grisé sur mobile seulement : le panneau couvre presque tout l'écran, ce qui est derrière n'est plus cliquable */}
          {backdrop && (
            <motion.div
              key="backdrop"
              aria-hidden
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, transition: { duration: 0.12 } }}
              onClick={onClose}
              className="fixed inset-0 z-30 bg-black/30 sm:hidden"
            />
          )}
          <motion.aside
            key="sheet"
            ref={panel}
            role="dialog"
            aria-label={label}
            tabIndex={-1}
            initial={{ opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98, transition: { duration: 0.15 } }}
            transition={{ type: "spring", stiffness: 380, damping: 30 }}
            className={`lifted fixed bottom-[calc(10rem+env(safe-area-inset-bottom))] z-40 overflow-hidden rounded-2xl border border-line bg-card outline-none ${
              side === "left" ? "left-3 origin-bottom-left sm:left-6" : "right-3 origin-bottom-right sm:right-6"
            } ${className}`}
          >
            {children}
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}

/** Bouton rond du bas de l'écran (56 px) avec son libellé visible dessous. */
export function SheetTrigger({
  ref,
  icon,
  label,
  ariaLabel,
  expanded,
  disabled,
  onClick,
  badge,
}: {
  ref: RefObject<HTMLButtonElement | null>;
  icon: ReactNode;
  label: string;
  ariaLabel?: string;
  expanded: boolean;
  disabled?: boolean;
  onClick: () => void;
  badge?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-1">
      <motion.button
        ref={ref}
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-expanded={expanded}
        aria-label={ariaLabel ?? label}
        whileTap={{ scale: 0.92 }}
        className={`relative grid size-14 place-items-center rounded-full border transition disabled:cursor-not-allowed disabled:opacity-50 ${
          expanded ? "border-ink bg-ink text-on-ink" : "border-line bg-card text-ink hover:border-line-strong"
        }`}
      >
        {icon}
        {badge}
      </motion.button>
      <span aria-hidden className="text-xs font-semibold text-muted">
        {label}
      </span>
    </div>
  );
}
