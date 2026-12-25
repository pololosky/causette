import { useMemo, useSyncExternalStore } from "react";
import type { Settings } from "./api";
import { getScenario } from "./scenarios";

const KEY = "causette-settings";

export const DEFAULT_SETTINGS: Settings = { native_lang: "fr", target_lang: "en", level: "A2" };

function subscribe(cb: () => void) {
  window.addEventListener("storage", cb);
  return () => window.removeEventListener("storage", cb);
}

// Le navigateur peut refuser le stockage local (cookies bloqués, certains modes privés, page intégrée) :
// localStorage lève alors une erreur. Sans ces protections, les pages des modes restaient blanches.
function readRaw(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null; // comme si rien n'était enregistré : les réglages par défaut s'appliquent
  }
}

/** undefined = pas encore lu (rendu serveur), null = aucun réglage enregistré. */
export function useStoredSettings(): Settings | null | undefined {
  const raw = useSyncExternalStore(subscribe, readRaw, () => undefined);
  return useMemo(() => {
    if (raw === undefined) return undefined;
    try {
      return raw ? (JSON.parse(raw) as Settings) : null;
    } catch {
      return null;
    }
  }, [raw]);
}

export function saveSettings(s: Settings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // stockage refusé : les réglages valent pour cette visite seulement
  }
}

export const GREETINGS: Record<Settings["target_lang"], string> = {
  en: "Hi! I'm Causette. How was your day?",
  fr: "Salut ! Moi, c'est Causette. Comment s'est passée ta journée ?",
};

/** Première réplique de Causette : son accueil habituel, ou celle de son rôle dans une mise en situation. */
export function greetingFor(s: Settings): string {
  return getScenario(s.scenario).opening?.[s.target_lang] ?? GREETINGS[s.target_lang];
}

/** Idées de premiers messages du mode écrit, adaptées à la mise en situation. */
export function startersFor(s: Settings): string[] {
  return getScenario(s.scenario).starters?.[s.target_lang] ?? STARTERS[s.target_lang];
}

/** Idées de premiers messages, affichées sur l'écran d'accueil du mode écrit. */
export const STARTERS: Record<Settings["target_lang"], string[]> = {
  en: ["Yesterday I go to the cinema with my friends.", "I want to talk about my job.", "What should I visit in London?"],
  fr: ["Hier, je suis allé au marché avec ma sœur.", "J'aimerais parler de mes vacances.", "Quel plat français tu me conseilles ?"],
};
