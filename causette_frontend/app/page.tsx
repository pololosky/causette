"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Lang, Level, Settings } from "@/lib/api";
import { saveSettings, useStoredSettings } from "@/lib/settings";

const LANGS: { value: Lang; label: string }[] = [
  { value: "fr", label: "Français" },
  { value: "en", label: "English" },
];
const LEVELS: Level[] = ["A1", "A2", "B1", "B2", "C1"];

const DEFAULTS: Settings = { native_lang: "fr", target_lang: "en", level: "A2" };

export default function Home() {
  const stored = useStoredSettings();
  // key : le formulaire repart des réglages enregistrés une fois localStorage lu
  return <SetupForm key={stored ? "stored" : "default"} initial={stored ?? DEFAULTS} />;
}

function SetupForm({ initial }: { initial: Settings }) {
  const router = useRouter();
  const [native, setNative] = useState<Lang>(initial.native_lang);
  const [target, setTarget] = useState<Lang>(initial.target_lang);
  const [level, setLevel] = useState<Level>(initial.level);

  const valid = native !== target;

  function start() {
    if (!valid) return;
    saveSettings({ native_lang: native, target_lang: target, level });
    router.push("/chat");
  }

  const select = "rounded-lg border border-zinc-300 bg-white px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900";

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 p-8">
      <div>
        <h1 className="text-4xl font-bold">Causette</h1>
        <p className="mt-1 text-zinc-600 dark:text-zinc-400">On fait la causette ? / Let&apos;s have a chat!</p>
      </div>

      <label className="flex flex-col gap-1">
        Ma langue maternelle
        <select className={select} value={native} onChange={(e) => setNative(e.target.value as Lang)}>
          {LANGS.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
        </select>
      </label>

      <label className="flex flex-col gap-1">
        Langue à apprendre
        <select className={select} value={target} onChange={(e) => setTarget(e.target.value as Lang)}>
          {LANGS.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
        </select>
      </label>

      <label className="flex flex-col gap-1">
        Niveau
        <select className={select} value={level} onChange={(e) => setLevel(e.target.value as Level)}>
          {LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
        </select>
      </label>

      {!valid && <p className="text-sm text-red-600">Les deux langues doivent être différentes.</p>}

      <button
        type="button"
        onClick={start}
        disabled={!valid}
        className="rounded-full bg-blue-600 px-6 py-3 font-semibold text-white disabled:opacity-50"
      >
        Commencer
      </button>
    </main>
  );
}
