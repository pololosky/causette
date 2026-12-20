import { useMemo, useSyncExternalStore } from "react";
import type { Settings } from "./api";

const KEY = "causette-settings";

function subscribe(cb: () => void) {
  window.addEventListener("storage", cb);
  return () => window.removeEventListener("storage", cb);
}

/** undefined = pas encore lu (rendu serveur), null = aucun réglage enregistré. */
export function useStoredSettings(): Settings | null | undefined {
  const raw = useSyncExternalStore(
    subscribe,
    () => localStorage.getItem(KEY),
    () => undefined,
  );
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
  localStorage.setItem(KEY, JSON.stringify(s));
}

export const GREETINGS: Record<Settings["target_lang"], string> = {
  en: "Hi! I'm Causette. How was your day?",
  fr: "Salut ! Moi, c'est Causette. Comment s'est passée ta journée ?",
};
