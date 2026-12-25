import type { ChatMessage } from "@/components/MessageBubble";
import type { Mode } from "./api";
import { toast } from "sonner";
import { getScenario, missionComplete, missionDone, type ScenarioId } from "./scenarios";

/** Seuils des étoiles : assez exigeants pour que la 3e se mérite, atteignables au niveau choisi. */
export const ACCURACY_GOAL = 70; // % de messages sans faute
export const PRONUNCIATION_GOAL = 70; // % de messages sans mot à reprononcer (oral)
export const MAX_HELPS = 1; // « Aide-moi » utilisés au plus (oral)
export const WORDS_GOAL = 5; // mots par message en moyenne (écrit)

export type Criterion = { label: string; detail: string; met: boolean };

export type MissionScore = {
  steps: { id: string; label: string; done: boolean }[];
  complete: boolean;
  stars: number; // 0 à 3 ; 0 tant que la mission n'est pas accomplie
  criteria: Criterion[]; // une étoile chacun
};

const pct = (n: number, total: number) => (total ? Math.round((100 * n) / total) : 0);
const countWords = (text: string) => text.match(/\p{L}[\p{L}\p{M}'’-]*/gu)?.length ?? 0;

/**
 * Score d'une mise en situation, calculé ici à partir des messages (pas d'appel au tuteur) :
 * 1 étoile pour la mission accomplie, 1 pour la justesse, 1 pour la prononciation sans trop d'aide
 * (oral) ou des phrases complètes (écrit). Sans mission accomplie : 0 étoile.
 * null en discussion libre.
 */
export function missionScore(scenarioId: ScenarioId | undefined, mode: Mode, messages: ChatMessage[]): MissionScore | null {
  const scenario = getScenario(scenarioId);
  if (!scenario.steps?.length) return null;
  const done = missionDone(messages);
  const steps = scenario.steps.map((st) => ({ ...st, done: done.includes(st.id) }));
  const complete = steps.every((st) => st.done);
  const doneCount = steps.filter((st) => st.done).length;

  const mine = messages.filter((m) => m.role === "user");
  const accuracy = pct(mine.filter((m) => !m.corrections?.length).length, mine.length);
  const criteria: Criterion[] = [
    {
      label: "Mission accomplie",
      detail: `${doneCount} étape${doneCount > 1 ? "s" : ""} sur ${steps.length}`,
      met: complete,
    },
    {
      label: "Des phrases justes",
      detail: `${accuracy} % de tes messages sans faute (objectif ${ACCURACY_GOAL} %)`,
      met: mine.length > 0 && accuracy >= ACCURACY_GOAL,
    },
  ];
  if (mode === "speaking") {
    const clear = pct(mine.filter((m) => !m.pronunciation?.length).length, mine.length);
    const helps = mine.filter((m) => m.helped).length;
    criteria.push({
      label: "Bien prononcé, sans trop d'aide",
      detail: `${clear} % de messages sans mot à reprendre (objectif ${PRONUNCIATION_GOAL} %) · « Aide-moi » ${helps} fois (${MAX_HELPS} au plus)`,
      met: mine.length > 0 && clear >= PRONUNCIATION_GOAL && helps <= MAX_HELPS,
    });
  } else {
    const avg = mine.length ? Math.round(mine.reduce((n, m) => n + countWords(m.content), 0) / mine.length) : 0;
    criteria.push({
      label: "Des phrases complètes",
      detail: `${avg} mot${avg > 1 ? "s" : ""} par message en moyenne (objectif ${WORDS_GOAL})`,
      met: avg >= WORDS_GOAL,
    });
  }
  const stars = complete ? criteria.filter((c) => c.met).length : 0;
  return { steps, complete, stars, criteria };
}

/**
 * Après un tour : notifie chaque étape qui vient d'être réussie et dit si la mission vient
 * d'être accomplie (pour ouvrir l'écran de fin une seule fois). Mission accomplie : pas de
 * notification, l'écran de fin le dit (et les notifications le cacheraient).
 */
export function announceSteps(scenarioId: ScenarioId | undefined, before: string[], after: string[]): boolean {
  const scenario = getScenario(scenarioId);
  if (missionComplete(scenario, after) && !missionComplete(scenario, before)) return true;
  const steps = scenario.steps ?? [];
  for (const st of steps) {
    if (after.includes(st.id) && !before.includes(st.id)) {
      toast.success(`Étape réussie : ${st.label}`, { description: `Mission · ${scenario.title}` });
    }
  }
  return false;
}

/** Ouvre l'écran de fin de mission, sans notification restée par-dessus. */
export function openMissionEnd(open: () => void) {
  toast.dismiss();
  open();
}
