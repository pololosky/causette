"use client";
import { ChevronDown, Circle, CircleCheck, ClipboardCheck, Lightbulb, Loader2, RotateCcw, Star, Trophy } from "lucide-react";
import { useEffect, useState } from "react";
import CorrectionsRecap, { countCorrections } from "@/components/CorrectionsRecap";
import type { ChatMessage } from "@/components/MessageBubble";
import ListenButton from "@/components/ListenButton";
import Modal from "@/components/Modal";
import { LANG_LABELS, LEVELS, type Mode, type Settings, type Summary, summarize } from "@/lib/api";
import { type MissionScore, missionScore } from "@/lib/mission";
import { getScenario, SCENARIOS, type ScenarioId } from "@/lib/scenarios";

const MAX_MESSAGES = 60; // limite du back
const MAX_CORRECTIONS = 60;

type Result = { forLength: number; data?: Summary; failed?: boolean };

/** Chiffre du bilan (tuile) : libellé court, valeur en gras, couleurs de texte. */
function StatTile({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl bg-paper px-3 py-2.5">
      <p className="text-xs font-semibold text-muted">{label}</p>
      <p className="headline text-3xl text-ink">{value.toLocaleString("fr-FR")}</p>
    </div>
  );
}

const VERDICT = ["", "Mission accomplie : de quoi progresser encore.", "Très bien joué !", "Parfait, rien à redire !"];

/** Résultat d'une mise en situation : étoiles (0 à 3), puis ce qui les donne (calculé dans lib/mission.ts). */
function MissionResult({ score }: { score: MissionScore }) {
  const left = score.steps.filter((st) => !st.done).map((st) => st.label.toLowerCase());
  return (
    <section aria-labelledby="mission-result" className="mb-4 rounded-xl border border-line p-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <p role="img" aria-label={`${score.stars} étoile${score.stars > 1 ? "s" : ""} sur 3`} className="flex gap-1">
          {[1, 2, 3].map((n) => (
            <Star
              key={n}
              aria-hidden
              strokeWidth={1.75}
              className={`size-8 ${n <= score.stars ? "fill-primary text-primary" : "text-line-strong"}`}
            />
          ))}
        </p>
        <div className="min-w-0">
          <h3 id="mission-result" className="headline text-xl text-ink">
            {score.complete ? "Mission réussie !" : "Mission inachevée"}
          </h3>
          <p className="text-sm text-muted">
            {score.complete ? VERDICT[score.stars] : `Il te reste : ${left.join(", ")}. Continue la conversation pour finir.`}
          </p>
        </div>
      </div>
      <ul className="mt-3 space-y-2 border-t border-line pt-3">
        {score.criteria.map((c) => (
          <li key={c.label} className="flex gap-2.5">
            {c.met ? (
              <CircleCheck aria-hidden className="mt-0.5 size-5 shrink-0 text-good" />
            ) : (
              <Circle aria-hidden className="mt-0.5 size-5 shrink-0 text-line-strong" />
            )}
            <span className="min-w-0">
              <span className="font-semibold text-ink">{c.label}</span>
              <span className="sr-only">{c.met ? " : réussi" : " : pas encore"}</span>
              <span className="block text-sm text-muted">{c.detail}</span>
            </span>
          </li>
        ))}
      </ul>
      {!score.complete && (
        <p className="mt-3 text-xs text-muted">Les étoiles se gagnent une fois la mission accomplie.</p>
      )}
    </section>
  );
}

/** Fin de mission : les autres situations, à lancer d'un clic (et la discussion libre). */
function OtherMissions({ current, onPick }: { current: ScenarioId | undefined; onPick: (id: ScenarioId) => void }) {
  const others = SCENARIOS.filter((s) => s.id !== current);
  return (
    <section aria-labelledby="other-missions" className="mb-4">
      <h3 id="other-missions" className="mb-2 text-sm font-semibold text-ink">
        Envie d&apos;une autre mission ?
      </h3>
      <ul className="grid grid-cols-2 gap-2">
        {others.map((s) => (
          <li key={s.id}>
            <button
              type="button"
              onClick={() => onPick(s.id)}
              className="card card-hover flex min-h-11 w-full items-center gap-2.5 px-3 py-2 text-left text-sm font-semibold text-ink"
            >
              <s.icon aria-hidden className="size-4 shrink-0 text-primary" />
              {s.title}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-6">
      <h3 className="mb-2.5 text-sm font-semibold text-ink">{title}</h3>
      {children}
    </section>
  );
}

/**
 * Bilan de fin de conversation : chiffres (calculés ici), puis analyse du tuteur (/api/summary) :
 * phrase d'ensemble, points forts, fautes qui reviennent, vocabulaire, conseil.
 * Le bilan est gardé tant qu'aucun nouveau message n'arrive (rouvrir ne relance pas l'appel).
 * En bas, toutes les corrections message par message (repliées : utile si la conversation est longue).
 */
export default function SummaryDialog({
  open,
  onClose,
  onNewConversation,
  onSwitchScenario,
  messages,
  settings,
  mode,
  onJump,
}: {
  open: boolean;
  onClose: () => void;
  onNewConversation: () => void;
  onSwitchScenario?: (id: ScenarioId) => void; // fin de mission : en lancer une autre
  messages: ChatMessage[]; // conversation complète, accueil compris
  settings: Settings;
  mode: Mode;
  onJump?: (index: number) => void; // indice dans `messages` : retrouver une correction dans le fil
}) {
  const [result, setResult] = useState<Result | null>(null);
  const [showAll, setShowAll] = useState(false); // « Toutes les corrections » dépliée
  const [attempt, setAttempt] = useState(0); // « Réessayer » relance l'appel

  const userMessages = messages.filter((m) => m.role === "user");
  const corrections = userMessages.flatMap((m) => m.corrections ?? []);
  const recapCount = countCorrections(messages); // fautes + mots mal prononcés
  const mispronounced = [
    ...new Map(userMessages.flatMap((m) => m.pronunciation ?? []).map((p) => [p.word.toLowerCase(), p])).values(),
  ];
  const words = userMessages.reduce((n, m) => n + (m.content.match(/\p{L}[\p{L}\p{M}'’-]*/gu)?.length ?? 0), 0);
  const enough = userMessages.length > 0;
  const current = result?.forLength === messages.length ? result : null;
  const loading = open && enough && !current;

  // Demande le bilan à l'ouverture (et après « Réessayer ») ; rien si déjà fait pour ces messages
  useEffect(() => {
    if (!open || !enough || current) return;
    let cancelled = false;
    const forLength = messages.length;
    summarize(
      settings,
      mode,
      messages.slice(-MAX_MESSAGES).map(({ role, content }) => ({ role, content })),
      corrections.slice(-MAX_CORRECTIONS),
      mispronounced.map((p) => p.word).slice(0, 30),
    )
      .then((data) => !cancelled && setResult({ forLength, data }))
      .catch(() => !cancelled && setResult({ forLength, failed: true }));
    return () => {
      cancelled = true;
    };
    // `corrections` et `mispronounced` découlent de `messages` : inutile de les suivre en plus
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, enough, current, messages, settings, mode, attempt]);

  const level = LEVELS.find((l) => l.value === settings.level)?.label.toLowerCase() ?? settings.level;
  const langName = LANG_LABELS[settings.target_lang].inFrench;
  const subtitle = `${langName.charAt(0).toUpperCase()}${langName.slice(1)} · niveau ${settings.level} (${level}) · ${mode === "speaking" ? "à l'oral" : "à l'écrit"}${settings.scenario && settings.scenario !== "free" ? ` · ${getScenario(settings.scenario).title.toLowerCase()}` : ""}`;
  const data = current?.data;
  const score = missionScore(settings.scenario, mode, messages); // null en discussion libre

  return (
    <Modal
      open={open}
      onClose={onClose}
      icon={score?.complete ? <Trophy className="size-5" /> : <ClipboardCheck className="size-5" />}
      title={score?.complete ? "Fin de la mission" : "Bilan de la conversation"}
      subtitle={subtitle}
      closeLabel="Fermer le bilan"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="btn btn-outline"
          >
            Continuer la conversation
          </button>
          {enough && (
            <button
              type="button"
              onClick={onNewConversation}
              className="btn btn-dark"
            >
              {score ? "Rejouer la mission" : "Nouvelle conversation"}
            </button>
          )}
        </>
      }
    >
      {!enough ? (
        <p className="py-10 text-center text-muted">
          Discute un peu avec Causette avant de faire le bilan : il n&apos;y a encore aucun message de ta part.
        </p>
      ) : (
        <>
          {score && <MissionResult score={score} />}
          {score?.complete && onSwitchScenario && <OtherMissions current={settings.scenario} onPick={onSwitchScenario} />}
          <div className="grid grid-cols-3 gap-2">
            <StatTile label="Messages" value={userMessages.length} />
            <StatTile label="Mots" value={words} />
            <StatTile label="Corrections" value={corrections.length} />
          </div>

          {loading && (
            <div role="status" className="mt-6">
              <p className="flex items-center gap-2 text-sm text-muted">
                <Loader2 className="size-4 animate-spin" /> Causette prépare ton bilan…
              </p>
              <div aria-hidden className="mt-4 space-y-3">
                {[90, 70, 80].map((w) => (
                  <div key={w} className="h-4 animate-pulse rounded-full bg-line/60" style={{ width: `${w}%` }} />
                ))}
              </div>
            </div>
          )}

          {current?.failed && (
            <div role="alert" className="mt-6 rounded-xl border border-accent/30 bg-accent-soft p-4">
              <p className="text-sm text-ink">Le bilan n&apos;a pas pu être préparé. Les chiffres ci-dessus restent valables.</p>
              <button
                type="button"
                onClick={() => {
                  setResult(null);
                  setAttempt((n) => n + 1);
                }}
                className="btn btn-dark mt-3 px-4 text-sm"
              >
                <RotateCcw className="size-4" /> Réessayer
              </button>
            </div>
          )}

          {data && (
            <>
              <p className="headline mt-6 text-2xl text-ink">{data.headline}</p>

              {data.strengths.length > 0 && (
                <Section title="Tes points forts">
                  <ul className="space-y-2">
                    {data.strengths.map((s, i) => (
                      <li key={i} className="flex gap-2.5 text-ink">
                        <CircleCheck aria-hidden className="mt-0.5 size-5 shrink-0 text-good" />
                        <span>
                          {s.text}
                          {s.quote && (
                            <span className="mt-0.5 block text-sm italic text-muted" lang={settings.target_lang}>
                              « {s.quote} »
                            </span>
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>
                </Section>
              )}

              {data.mistakes.length > 0 && (
                <Section title="À retravailler">
                  <div className="space-y-3">
                    {data.mistakes.map((m, i) => (
                      <div key={i} className="card border-l-[3px] border-l-accent p-4">
                        <p className="font-bold text-ink">{m.pattern}</p>
                        {m.explanation && <p className="mt-1 text-sm leading-relaxed text-muted">{m.explanation}</p>}
                        {m.examples.length > 0 && (
                          <ul className="mt-2.5 space-y-1 text-sm">
                            {m.examples.map((ex, j) => (
                              <li key={j} className="flex flex-wrap items-center gap-x-1.5">
                                <span className="wrong text-muted">{ex.original}</span>
                                <span aria-hidden className="text-accent">→</span>
                                <span className="sr-only">devient</span>
                                <span className="mark font-semibold">{ex.corrected}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    ))}
                  </div>
                </Section>
              )}
            </>
          )}

          {mispronounced.length > 0 && (
            <Section title="Prononciation à travailler">
              <ul className="space-y-2">
                {mispronounced.map((p) => (
                  <li key={p.word} className="flex items-center gap-3 rounded-xl bg-primary-soft py-2 pl-4 pr-2">
                    <div className="min-w-0 flex-1">
                      <span className="font-bold text-ink">{p.word}</span>
                      {p.phonetic && <span className="ml-2 text-muted">/{p.phonetic.replace(/^\/|\/$/g, "")}/</span>}
                    </div>
                    <ListenButton text={p.word} lang={settings.target_lang} label={`Écouter la bonne prononciation de « ${p.word} »`} />
                  </li>
                ))}
              </ul>
            </Section>
          )}

          {data && data.vocabulary.length > 0 && (
            <Section title="Vocabulaire à retenir">
              <ul className="card divide-y divide-line">
                {data.vocabulary.map((v) => (
                  <li key={v.word} className="flex items-center gap-3 py-2 pl-4 pr-2">
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-ink" lang={settings.target_lang}>
                        {v.word}
                      </p>
                      {v.translation && <p className="text-sm text-muted">{v.translation}</p>}
                    </div>
                    <ListenButton text={v.word} lang={settings.target_lang} />
                  </li>
                ))}
              </ul>
            </Section>
          )}

          {data?.tip && (
            <Section title="Pour la prochaine fois">
              <p className="flex gap-2.5 rounded-xl bg-marker-soft p-4 text-ink">
                <Lightbulb aria-hidden className="mt-0.5 size-5 shrink-0 text-ink" />
                <span>{data.tip}</span>
              </p>
            </Section>
          )}

          {recapCount > 0 && (
            <section className="mt-6 border-t border-line pt-4">
              <button
                type="button"
                onClick={() => setShowAll((v) => !v)}
                aria-expanded={showAll}
                aria-controls="summary-all-corrections"
                className="-mx-2 flex min-h-11 w-[calc(100%+1rem)] items-center justify-between rounded-lg px-2 text-left text-sm font-semibold text-ink hover:bg-panel"
              >
                Toutes les corrections ({recapCount})
                <ChevronDown aria-hidden className={`size-4 text-muted transition-transform ${showAll ? "rotate-180" : ""}`} />
              </button>
              {showAll && (
                <div id="summary-all-corrections" className="mt-3">
                  <CorrectionsRecap messages={messages} lang={settings.target_lang} onJump={onJump} />
                </div>
              )}
            </section>
          )}
        </>
      )}
    </Modal>
  );
}
