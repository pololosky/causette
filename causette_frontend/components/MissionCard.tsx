import { Check } from "lucide-react";
import type { Settings } from "@/lib/api";
import { getScenario } from "@/lib/scenarios";

/**
 * Rappel de la mise en situation : la mission et ses étapes, cochées au fil de la conversation
 * (le tuteur dit lesquelles sont réussies). Rien en discussion libre.
 */
export default function MissionCard({
  settings,
  done = [],
  className = "",
}: {
  settings: Settings;
  done?: string[]; // identifiants des étapes réussies
  className?: string;
}) {
  const scenario = getScenario(settings.scenario);
  if (!scenario.mission) return null;
  const Icon = scenario.icon;
  const steps = scenario.steps ?? [];
  const count = steps.filter((st) => done.includes(st.id)).length;
  return (
    <section
      aria-label={`Mise en situation : ${scenario.title}`}
      className={`card flex w-full max-w-md items-start gap-3 px-4 py-2.5 text-left sm:max-w-xl ${className}`}
    >
      <span className="tile mt-0.5 size-9">
        <Icon className="size-[18px]" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex items-baseline justify-between gap-2 text-sm font-semibold text-ink">
          Mission · {scenario.title}
          {steps.length > 0 && (
            <span className="shrink-0 text-xs font-medium tabular-nums text-muted">
              {count}/{steps.length}
              <span className="sr-only"> étapes réussies</span>
            </span>
          )}
        </p>
        {steps.length > 0 ? (
          <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
            {steps.map((st) => {
              const ok = done.includes(st.id);
              return (
                <li key={st.id} className={`flex items-center gap-1.5 text-sm ${ok ? "text-ink" : "text-muted"}`}>
                  <span
                    aria-hidden
                    className={`grid size-4 shrink-0 place-items-center rounded-full transition-colors ${
                      ok ? "bg-primary text-white" : "border-[1.5px] border-line-strong"
                    }`}
                  >
                    {ok && <Check className="size-3" strokeWidth={3} />}
                  </span>
                  <span className={ok ? "line-through decoration-muted" : ""}>{st.label}</span>
                  <span className="sr-only">{ok ? " (réussie)" : " (à faire)"}</span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-muted">{scenario.mission}</p>
        )}
      </div>
    </section>
  );
}
