/**
 * Icône de Causette : un visage rond qui parle, d'où s'échappent des signes de langues
 * (文, ア, A), tracés au trait pour rester nets sans dépendre des polices.
 * Même dessin que app/icon.svg (onglet) : changer les deux ensemble.
 */
export default function AppIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden className={className}>
      <rect width="64" height="64" rx="14" fill="#2f5bea" />
      <circle cx="25" cy="40" r="17" fill="#f9f6f2" />
      <circle cx="21.5" cy="36" r="2.1" fill="#141414" />
      <circle cx="30.5" cy="36" r="2.1" fill="#141414" />
      <path d="M27.5 43.2 H37 Q36.6 50.4 32.2 50.4 Q28 50.4 27.5 43.2 Z" fill="#141414" />
      <g fill="none" stroke="#ffffff" strokeLinecap="round" strokeLinejoin="round">
        <path strokeWidth="2.5" d="M43.5 43 L47 35 L50.5 43 M44.8 40 H49.2" />
        <path strokeWidth="2.5" d="M48.5 21.5 H56.5 Q55.5 25 52.5 26.3 M52.3 24.6 Q52.1 28.8 49.1 30.6" />
        <path strokeWidth="2.6" d="M39 6.5 V8.6 M33 10.5 H45 M35.6 10.5 Q38 17 45.2 19.8 M42.4 10.5 Q40 17 32.8 19.8" />
      </g>
    </svg>
  );
}
