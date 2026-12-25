"use client";
import { X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { type ReactNode, useEffect, useId, useRef } from "react";

/**
 * Fenêtre modale commune (bilan, récapitulatif des corrections) : panneau du bas sur mobile,
 * centré sur PC. Focus à l'intérieur, Tab y reste, Échap et le fond ferment, focus rendu à la fermeture.
 */
export default function Modal({
  open,
  onClose,
  icon,
  title,
  subtitle,
  closeLabel,
  footer,
  children,
}: {
  open: boolean;
  onClose: () => void;
  icon: ReactNode;
  title: string;
  subtitle?: string;
  closeLabel: string; // nom du bouton ✕, lu par les lecteurs d'écran
  footer?: ReactNode;
  children: ReactNode;
}) {
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const returnFocus = useRef<Element | null>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    if (!open) return;
    returnFocus.current = document.activeElement;
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseRef.current();
      if (e.key !== "Tab" || !panel.current) return;
      const items = panel.current.querySelectorAll<HTMLElement>("button:not([disabled]), a[href]");
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === panel.current)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      (returnFocus.current as HTMLElement | null)?.focus?.({ preventScroll: true });
    };
  }, [open]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
          <motion.div
            aria-hidden
            onClick={onClose}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.15 } }}
            className="absolute inset-0 bg-black/45"
          />
          <motion.div
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            tabIndex={-1}
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 24, transition: { duration: 0.18 } }}
            transition={{ type: "spring", stiffness: 340, damping: 32 }}
            className="lifted relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl bg-card outline-none sm:max-w-lg sm:rounded-2xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-line py-3 pl-5 pr-2">
              <div className="flex items-center gap-3 pt-1">
                <span aria-hidden className="tile size-10">
                  {icon}
                </span>
                <div>
                  <h2 id={titleId} className="headline text-xl text-ink">
                    {title}
                  </h2>
                  {subtitle && <p className="text-xs text-muted">{subtitle}</p>}
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={closeLabel}
                className="grid size-11 shrink-0 place-items-center rounded-full text-muted hover:bg-panel hover:text-ink"
              >
                <X className="size-5" />
              </button>
            </div>

            {/* relative : les textes sr-only des cartes restent dans la zone qui défile */}
            <div className="relative flex-1 overflow-y-auto px-5 pb-6 pt-5">{children}</div>

            {footer && (
              <div className="flex flex-col-reverse gap-3 border-t border-line px-5 pb-[max(1rem,calc(env(safe-area-inset-bottom)+0.5rem))] pt-3 sm:flex-row sm:justify-end">
                {footer}
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
