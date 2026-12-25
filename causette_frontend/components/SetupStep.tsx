"use client";
import { ArrowLeft, AudioLines, PenLine } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { LANG_LABELS, LEVELS, type Lang, type Level, type Mode, type Settings } from "@/lib/api";
import { getScenario, SCENARIOS, type ScenarioId } from "@/lib/scenarios";
import ThemeToggle from "./ThemeToggle";

const LANGS = Object.keys(LANG_LABELS) as Lang[];

// Choix : noir quand il est pris, carte blanche à filet fin sinon
const CHOICE_ON = "rounded-xl border border-ink bg-ink text-on-ink";
const CHOICE_OFF = "card card-hover text-ink";
const other = (l: Lang): Lang => (l === "fr" ? "en" : "fr");

function Segmented<T extends string>({
  value,
  options,
  onChange,
  labelledBy,
  className = "flex flex-wrap gap-2.5",
}: {
  value: T;
  options: { value: T; label: string; hint?: string }[];
  onChange: (v: T) => void;
  labelledBy: string; // id du titre du groupe, lu avec chaque choix par les lecteurs d'écran
  className?: string;
}) {
  return (
    <div role="group" aria-labelledby={labelledBy} className={className}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            onClick={() => onChange(o.value)}
            aria-pressed={active}
            className={`min-w-0 flex-1 px-4 py-2.5 text-left ${active ? CHOICE_ON : CHOICE_OFF}`}
          >
            <span className="block font-bold">{o.label}</span>
            {o.hint && <span className={`block text-xs ${active ? "text-on-ink/85" : "text-muted"}`}>{o.hint}</span>}
          </button>
        );
      })}
    </div>
  );
}

export default function SetupStep({
  mode,
  initial,
  onStart,
}: {
  mode: Mode;
  initial: Settings;
  onStart: (s: Settings) => void;
}) {
  const [native, setNative] = useState<Lang>(initial.native_lang);
  const [target, setTarget] = useState<Lang>(initial.target_lang === initial.native_lang ? other(initial.native_lang) : initial.target_lang);
  const [level, setLevel] = useState<Level>(initial.level);
  const [scenario, setScenario] = useState<ScenarioId>(getScenario(initial.scenario).id);

  // Deux langues seulement en V1 : choisir l'une fixe l'autre.
  const pickNative = (l: Lang) => { setNative(l); setTarget(other(l)); };
  const pickTarget = (l: Lang) => { setTarget(l); setNative(other(l)); };

  const langOptions = LANGS.map((l) => ({ value: l, label: LANG_LABELS[l].name }));
  const ModeIcon = mode === "writing" ? PenLine : AudioLines;

  const mission = getScenario(scenario).mission;

  // Sur PC, tout tient dans la hauteur de l'écran : langues côte à côte, niveaux sur une ligne,
  // situations sur deux lignes, bouton à côté de la mission. Sur mobile, une seule colonne.
  return (
    <main className="flex min-h-dvh flex-1 items-center justify-center px-4 pb-[max(2rem,env(safe-area-inset-bottom))] pt-4 sm:py-4">
      <div className="w-full max-w-lg lg:max-w-4xl">
        <div className="card p-5 sm:p-7">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <div className="flex items-center gap-3">
              <span className="tile size-11">
                <ModeIcon className="size-5" />
              </span>
              <div>
                <p className="text-sm font-semibold text-muted">{mode === "writing" ? "Pratique écrite" : "Pratique orale"}</p>
                <h1 className="headline text-2xl text-ink sm:text-3xl">Prépare ta conversation</h1>
              </div>
            </div>
            <div className="-mr-2 flex items-center">
              <ThemeToggle />
              <Link href="/" className="btn btn-quiet px-3 text-sm text-muted hover:text-ink">
                <ArrowLeft className="size-4" /> Changer de mode
              </Link>
            </div>
          </div>

          <section className="grid gap-5 lg:grid-cols-2 lg:gap-x-8">
            <div>
              <h2 id="setup-native" className="mb-2 text-sm font-semibold text-ink">1. Ma langue maternelle</h2>
              <Segmented value={native} options={langOptions} onChange={pickNative} labelledBy="setup-native" />
            </div>
            <div>
              <h2 id="setup-target" className="mb-2 text-sm font-semibold text-ink">2. La langue que je pratique</h2>
              <Segmented value={target} options={langOptions} onChange={pickTarget} labelledBy="setup-target" />
            </div>
            <div className="lg:col-span-2">
              <h2 id="setup-level" className="mb-2 text-sm font-semibold text-ink">3. Mon niveau</h2>
              <Segmented
                value={level}
                options={LEVELS.map((l) => ({ value: l.value, label: l.value, hint: l.label }))}
                onChange={setLevel}
                labelledBy="setup-level"
                className="flex flex-wrap gap-2.5 lg:grid lg:grid-cols-5"
              />
            </div>
            <div className="lg:col-span-2">
              <h2 id="setup-scenario" className="mb-2 text-sm font-semibold text-ink">4. La situation</h2>
              <div role="group" aria-labelledby="setup-scenario" aria-describedby="setup-mission" className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
                {SCENARIOS.map((sc) => {
                  const active = sc.id === scenario;
                  const Icon = sc.icon;
                  return (
                    <button
                      key={sc.id}
                      type="button"
                      onClick={() => setScenario(sc.id)}
                      aria-pressed={active}
                      className={`flex min-h-12 items-center gap-2 px-3 py-2 text-left text-sm font-semibold ${active ? CHOICE_ON : CHOICE_OFF}`}
                    >
                      <Icon className={`size-4 shrink-0 ${active ? "text-on-ink" : "text-primary-strong"}`} />
                      {sc.title}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          <div className="mt-5 flex flex-col gap-4 lg:flex-row lg:items-center lg:gap-8">
            <p id="setup-mission" className="min-h-10 flex-1 text-sm text-muted lg:min-h-0">
              {mission ? <>Ta mission : {mission}</> : "Causette discute avec toi de tout et de rien."}
            </p>
            <button
              type="button"
              onClick={() => onStart({ native_lang: native, target_lang: target, level, scenario })}
              className="btn btn-dark w-full shrink-0 px-8 py-3 lg:w-auto"
            >
              Commencer
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}
