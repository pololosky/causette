"use client";
import { Moon, Sun } from "lucide-react";
import { useLayoutEffect } from "react";
import { applyTheme, resolveTheme, saveTheme, useTheme } from "@/lib/theme";

/** Bouton clair / sombre (44 px). Le choix est enregistré ; sans choix, l'app suit le système. */
export default function ThemeToggle({ className = "" }: { className?: string }) {
  const theme = useTheme();

  // En développement, React remonte <html> une seconde fois et efface l'attribut posé par le script
  // du <head> : on le repose avant l'affichage. Sans effet en production.
  useLayoutEffect(() => {
    applyTheme(resolveTheme());
  }, []);

  const next = theme === "dark" ? "light" : "dark";
  return (
    <button
      type="button"
      onClick={() => saveTheme(next)}
      aria-label={next === "dark" ? "Passer en mode sombre" : "Passer en mode clair"}
      title={next === "dark" ? "Mode sombre" : "Mode clair"}
      className={`grid size-11 shrink-0 place-items-center rounded-lg text-ink transition hover:bg-panel ${className}`}
    >
      {theme === "dark" ? <Sun className="size-5 sm:size-4" /> : <Moon className="size-5 sm:size-4" />}
    </button>
  );
}
