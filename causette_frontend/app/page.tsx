import { ArrowRight, AudioLines, PenLine, Volume2 } from "lucide-react";
import Link from "next/link";
import Logo from "@/components/Logo";
import ThemeToggle from "@/components/ThemeToggle";

// Écrans peu hauts (portables) : tout resserrer pour tenir sans défiler
const SHORT = "[@media(max-height:700px)]";

/** Petit aperçu du mode écrit : un message, sa correction, la réponse. */
function WritingPeek() {
  return (
    <div aria-hidden className="mt-5 [@media(max-height:700px)]:mt-4 space-y-1.5 rounded-lg bg-paper p-3 text-[13px] leading-snug [@media(max-height:640px)]:hidden">
      <p className="ml-auto w-fit rounded-xl rounded-br-sm bg-ink px-3 py-1.5 text-on-ink">I want eat a soup, please.</p>
      <p className="ml-auto w-fit rounded-lg border border-line bg-card px-2.5 py-1">
        <span className="wrong">want eat</span> → <span className="mark font-semibold">want to eat</span>
      </p>
      <p className="w-fit rounded-xl rounded-bl-sm border border-line bg-card px-3 py-1.5">Of course! Anything to drink?</p>
    </div>
  );
}

/** Petit aperçu du mode oral : l'onde de la voix et un mot à mieux prononcer. */
function SpeakingPeek() {
  const bars = [6, 10, 16, 22, 14, 26, 18, 30, 20, 12, 24, 16, 9, 14, 7];
  return (
    <div aria-hidden className="mt-5 [@media(max-height:700px)]:mt-4 space-y-2.5 rounded-lg bg-paper p-3 text-[13px] leading-snug [@media(max-height:640px)]:hidden">
      <div className="flex items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary text-white">
          <AudioLines className="size-5" />
        </span>
        <div className="flex h-8 flex-1 items-center gap-0.75">
          {bars.map((h, i) => (
            <span key={i} className="w-1 rounded-full bg-primary/60" style={{ height: h }} />
          ))}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="flex items-center gap-1.5 rounded-lg border border-line bg-card px-2.5 py-1">
          <Volume2 className="size-3.5" /> soup <span className="text-muted">/suːp/</span>
        </span>
        <span className="text-muted">
          Compris : <span className="mark">« soap »</span>
        </span>
      </div>
    </div>
  );
}

const MODES = [
  {
    href: "/writing",
    Icon: PenLine,
    title: "Écrire",
    text: "Discute par écrit. Chaque erreur est corrigée et expliquée sous ton message.",
    cta: "Commencer à écrire",
    Peek: WritingPeek,
  },
  {
    href: "/speaking",
    Icon: AudioLines,
    title: "Parler",
    text: "Parle à voix haute : Causette te répond de vive voix et note ta prononciation.",
    cta: "Commencer à parler",
    Peek: SpeakingPeek,
  },
];

export default function Home() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex items-center justify-between px-4 py-2.5 sm:px-6">
        <Logo />
        <nav aria-label="Modes" className="flex items-center gap-1 sm:gap-2">
          <Link href="/writing" className="btn btn-quiet hidden px-3 font-medium sm:inline-flex">
            Écrire
          </Link>
          <Link href="/speaking" className="btn btn-quiet hidden px-3 font-medium sm:inline-flex">
            Parler
          </Link>
          <ThemeToggle />
          <Link href="/writing" className="btn btn-dark">
            Commencer
          </Link>
        </nav>
      </header>

      <main className={`flex flex-1 flex-col px-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6 sm:pb-6 ${SHORT}:sm:pb-4`}>
        <section
          className={`flex flex-1 flex-col items-center rounded-2xl bg-panel px-4 pb-6 pt-8 sm:px-8 sm:pt-10 lg:justify-center ${SHORT}:pb-5 ${SHORT}:lg:pt-5`}
        >
          <p className="text-sm font-medium text-muted">Français ⇄ English</p>
          <h1 className={`headline mt-3 text-balance text-center text-4xl sm:text-5xl lg:text-6xl ${SHORT}:lg:text-5xl`}>
            On fait la causette ?
          </h1>
          <p className={`mt-4 max-w-3xl text-pretty text-center text-lg text-muted ${SHORT}:mt-3`}>
            Pratique une langue en discutant, sans pression. Choisis comment tu veux t&apos;entraîner.
          </p>

          <div className={`mt-8 grid w-full max-w-4xl gap-4 sm:grid-cols-2 sm:gap-5 ${SHORT}:mt-5`}>
            {MODES.map(({ href, Icon, title, text, cta, Peek }) => (
              <Link key={href} href={href} className={`card card-hover group flex flex-col p-5 sm:p-6 ${SHORT}:sm:p-5`}>
                <div className="flex items-center gap-3">
                  <span className="tile size-10">
                    <Icon className="size-5" />
                  </span>
                  <h2 className="text-xl font-semibold tracking-[-0.02em]">{title}</h2>
                </div>
                <p className="mt-3 leading-relaxed text-muted">{text}</p>
                <Peek />
                <span aria-hidden className="h-5 shrink-0 [@media(max-height:700px)]:h-4" />
                <span className="mt-auto inline-flex items-center gap-1.5 self-start font-semibold text-ink underline-offset-4 group-hover:underline">
                  {cta} <ArrowRight className="size-4 transition motion-safe:group-hover:translate-x-0.5" />
                </span>
              </Link>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
