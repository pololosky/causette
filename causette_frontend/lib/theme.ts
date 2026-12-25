import { useSyncExternalStore } from "react";
import { THEME_KEY as KEY } from "./theme-script";

/**
 * Thème clair / sombre, côté client. Le thème est l'attribut data-theme de <html> :
 *  - posé avant le premier affichage par THEME_SCRIPT (theme-script.ts, dans le <head> de layout.tsx) ;
 *  - choix enregistré dans localStorage s'il y en a un, sinon réglage du système (suivi en direct).
 */
export type Theme = "light" | "dark";

function stored(): Theme | null {
  try {
    const s = localStorage.getItem(KEY);
    return s === "dark" || s === "light" ? s : null;
  } catch {
    return null;
  }
}

/** Thème à appliquer : le choix enregistré, sinon celui du système. */
export function resolveTheme(): Theme {
  return stored() ?? (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
}

export function applyTheme(theme: Theme) {
  document.documentElement.setAttribute("data-theme", theme);
}

/** Enregistre le choix de l'utilisateur et l'applique. */
export function saveTheme(theme: Theme) {
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    // stockage indisponible (navigation privée stricte) : le choix vaut pour cette page seulement
  }
  applyTheme(theme);
}

// Lecture du thème affiché, mise à jour quand l'attribut de <html> change (bouton, système, autre onglet)
function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) applyTheme(resolveTheme());
  };
  window.addEventListener("storage", onStorage);
  return () => {
    observer.disconnect();
    window.removeEventListener("storage", onStorage);
  };
}
const snapshot = (): Theme => (document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light");
const serverSnapshot = (): Theme => "light";

/** Thème affiché, pour l'icône du bouton. Côté serveur : clair (la page est rendue en clair). */
export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, snapshot, serverSnapshot);
}
