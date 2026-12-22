"use client";
import { updateQuery } from "@/lib/routes";
import { useSearchParams } from "next/navigation";

import { useEffect, useState } from "react";
import { clearEvidence } from "@/lib/evidence";
import { advice, STATE_LABEL, targetGap, why, type State, type TopicStrength } from "@/lib/strengths";
import { readTarget, writeTarget } from "@/lib/practice";
import { stepsFor, type Step } from "@/lib/nextSteps";
import type { Subject } from "@/types/mobic";
import { useProgress } from "./useProgress";
import { SUBJECT_LIST } from "@/lib/subjects";
import StyledProgressTop from "./StyledProgressTop";
import { Streak, WeekStrip } from "@/components/home/StyledHome";

export interface ProgressActions {
  onOpenTopic: (topicId: string) => void;
  onStep: (kind: Step["kind"], topicId: string) => void;
  onGo: (view: "exam" | "games" | "chat" | "practice") => void;
  /** Sends a prompt to the tutor in Chat. */
  onAsk: (prompt: string) => void;
  /** Opens the saved-paper history for this course. */
  onHistory?: () => void;
}

const BAR: Record<string, string> = { none: "bg-transparent", thin: "bg-[color:var(--m-faint)]", needs: "bg-[color:var(--m-bad)]", getting: "bg-[color:var(--m-warn,#B45309)]", strong: "bg-ok" };

export function StrengthBar({ s }: { s: TopicStrength }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[color:var(--m-track)]" aria-hidden>
      <div className={`h-full rounded-full ${BAR[s.state]}`} style={{ width: `${s.pct ?? (s.n ? 12 : 0)}%` }} />
    </div>
  );
}

export function StateText({ s }: { s: TopicStrength }) {
  const tone = s.state === "needs" ? "text-[color:var(--m-bad)]" : s.state === "strong" ? "text-[color:var(--m-good)]" : "text-[color:var(--m-text)]";
  return <span className={`font-semibold ${tone}`}>{STATE_LABEL[s.state]}</span>;
}

function TopicRow({ s, actions, showUnit = false }: { s: TopicStrength; actions: ProgressActions; showUnit?: boolean }) {
  const onOpen = actions.onOpenTopic;
  const help = s.state === "needs" || s.state === "thin" || s.due || s.mismatch === "over";
  // Nothing recorded yet: the name alone. An empty bar plus "Not started" plus "No results yet" says the same thing three times.
  if (s.n === 0)
    return (
      <li>
        <button onClick={() => onOpen(s.topic.id)} className="w-full py-3 text-left font-medium leading-snug text-[color:var(--m-heading)] hover:bg-[color:var(--m-surface)]">
          {s.topic.name}
          {showUnit && <span className="block text-xs font-normal text-[color:var(--m-muted)]">{s.unit}</span>}
        </button>
      </li>
    );
  return (
    <li>
      <button onClick={() => onOpen(s.topic.id)} className="grid w-full grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 py-3 text-left hover:bg-[color:var(--m-surface)]">
        <span className="font-medium leading-snug text-[color:var(--m-heading)]">
          {s.topic.name}
          {showUnit && <span className="block text-xs font-normal text-[color:var(--m-muted)]">{s.unit}</span>}
        </span>
        <span className="text-sm">
          <StateText s={s} />
          {s.pct !== null && <span className="ml-2 tabular-nums text-[color:var(--m-muted)]">{s.pct}%</span>}
        </span>
        <span className="col-span-2 flex items-center gap-3">
          <span className="w-full max-w-[16rem]">
            <StrengthBar s={s} />
          </span>
          <span className="text-xs text-[color:var(--m-muted)]">
            {s.n === 0 ? "No results yet" : `${s.n} ${s.n === 1 ? "result" : "results"}`}
            {s.trend !== null && s.trend !== 0 ? ` · ${s.trend > 0 ? "up" : "down"} ${Math.abs(s.trend)} points lately` : ""}
            {s.due ? " · worth a refresh" : ""}
            {s.mismatch === "over" ? " · you said confident" : s.mismatch === "under" ? " · you said shaky, but it's going well" : ""}
          </span>
        </span>
      </button>
      <p className="pb-1 text-sm text-[color:var(--m-muted)]">{advice(s)}</p>
      {help && (
        <div className="flex flex-wrap gap-x-4 pb-2">
          <button onClick={() => actions.onStep("practise", s.topic.id)} aria-label={`Answer questions on ${s.topic.name}`} className="min-h-11 text-sm font-semibold text-[color:var(--m-accent-text)] underline underline-offset-4 hover:no-underline">
            Answer questions
          </button>
          <button onClick={() => onOpen(s.topic.id)} aria-label={`Read the notes on ${s.topic.name}`} className="min-h-11 text-sm font-semibold text-[color:var(--m-accent-text)] underline underline-offset-4 hover:no-underline">
            Read the notes
          </button>
        </div>
      )}
    </li>
  );
}

export default function ProgressView({
  subject,
  year,
  streak,
  actions,
}: {
  subject: Subject;
  year: 12 | 13;
  streak: number;
  actions: ProgressActions;
}) {
  const { evidence, strengths, ranked, units, grade, content, refresh } = useProgress(subject, year);
  const query = useSearchParams();
  const sort = query.get("sort") === "spec" ? "spec" : "weakest";
  const setSort = (sort:string) => updateQuery({sort});
  const [confirmClear, setConfirmClear] = useState(false);
  const rule = "border-[color:var(--m-border)]";
  const total = evidence.length;
  const touched = strengths.filter((s) => s.n > 0).length;
  const selfN = evidence.filter((e) => e.src === "selfmark").length;
  const focus = ranked.filter((s) => s.state !== "strong" || s.due).slice(0, 3);
  const filter = (["due", ...Object.keys(STATE_LABEL)].find(x => x === query.get("filter")) ?? "all") as "all" | State | "due";
  const setFilter = (filter:string) => updateQuery({filter});
  const [target, setTarget] = useState<string | null>(null);
  useEffect(() => setTarget(readTarget(subject)), [subject]);
  const keep = (t: TopicStrength) => filter === "all" || (filter === "due" ? t.due : t.state === filter);
  const practised = ranked.filter((t) => t.n > 0 && keep(t));
  const untouched = filter === "all" || filter === "none" ? strengths.filter((t) => t.n === 0) : [];
  const gradeOrder = grade.ready ? grade.order : [];
  const scored = strengths.filter((s) => s.pct !== null);
  const avg = scored.length ? Math.round(scored.reduce((a, s) => a + (s.pct as number), 0) / scored.length) : null;
  const sj = SUBJECT_LIST.find((x) => x.id === subject);
  const week = (() => {
    const days = [0, 0, 0, 0, 0, 0, 0];
    const t0 = new Date().setHours(0, 0, 0, 0);
    for (const e of evidence) {
      const d = Math.round((t0 - new Date(e.t).setHours(0, 0, 0, 0)) / 86400000);
      if (d >= 0 && d < 7) days[6 - d]++;
    }
    return days;
  })();

  return (
    <div className="m-page m-detail grid grid-cols-1 gap-y-6">
      <div className="min-w-0 space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <div>
          <h1 className="m-title">Progress</h1>
          <p className="mt-1 text-[15px] text-[color:var(--m-muted)]">See how your results change and what to practise next.</p>
        </div>
        {actions.onHistory && (
          <button onClick={actions.onHistory} className="min-h-10 rounded-lg px-3 text-sm font-medium text-[color:var(--m-accent-text)] hover:bg-primary/10">
            View paper history
          </button>
        )}
      </header>
      <div className="min-w-0">
          <StyledProgressTop colour={sj?.colour ?? "#6366F1"} courseName={sj?.name ?? ""} grade={grade} target={target} results={total} touched={touched} total={strengths.length} pct={avg} />
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
            <Streak n={streak} size={22} />
            <WeekStrip week={week} />
            <p className="text-sm text-[color:var(--m-muted)]">
              <strong className="text-lg tabular-nums text-[color:var(--m-heading)]">{week.reduce((a, b) => a + b, 0)}</strong> answered in the last 7 days
            </p>
          </div>
        </div>
      </div>

      <div className="m-detail-side min-w-0 space-y-8">
      <section aria-labelledby="pg-summary" className={`border-y py-5 ${rule}`}>
        <h2 id="pg-summary" className="sr-only">
          Summary
        </h2>
        {total === 0 && (
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <p className="text-[15px] text-[color:var(--m-text)]">Your results build up as you practise.</p>
            <button onClick={() => actions.onGo("practice")} className="btn-chunk !px-4 !py-2 !text-sm">
              Start a test
            </button>
          </div>
        )}
        <div>
          <label className="flex flex-wrap items-center gap-2 text-sm font-semibold text-[color:var(--m-muted)]">
            Target grade
            <select
              value={target ?? ""}
              onChange={(e) => {
                const v = e.target.value || null;
                setTarget(v);
                writeTarget(subject, v);
              }}
              className="min-h-11 rounded-lg border border-[color:var(--m-field)] bg-[color:var(--m-surface)] px-2 text-[color:var(--m-text)]"
            >
              <option value="">Not set</option>
              {(grade.ready ? grade.order.filter((g) => g !== "U") : ["A*", "A", "B", "C", "D", "E"]).map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </label>
          {target && grade.ready && <p className="mt-1 text-sm text-[color:var(--m-text)]">{targetGap(gradeOrder, grade.hi, target)}</p>}
          {target && !grade.ready && <p className="mt-1 text-xs text-[color:var(--m-muted)]">We&apos;ll compare your estimate with {target} once there are enough marked questions.</p>}
        </div>
      </section>

      {focus.length > 0 && total > 0 && (
        <section aria-labelledby="pg-next">
          <h2 id="pg-next" className="mb-1 m-section-title">
            Do this next
          </h2>
          <ul className={`divide-y border-y ${rule} divide-[color:var(--m-border)]`}>
            {focus.map((s) => {
              const first = content ? stepsFor(s, content[s.topic.id]).find((x) => x.kind !== "notes") : undefined;
              return (
                <li key={s.topic.id} className="flex flex-wrap items-center gap-x-6 gap-y-3 py-4">
                  <div className="min-w-0 flex-1 basis-64">
                    <p className="font-semibold leading-snug text-[color:var(--m-heading)]">{s.topic.name}</p>
                    <p className="mt-0.5 text-sm text-[color:var(--m-text)]">{why(s)}</p>
                    {first && <p className="mt-1 text-xs text-[color:var(--m-muted)]">Start with: {first.label}</p>}
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    {first && (
                      <button onClick={() => actions.onStep(first.kind, s.topic.id)} aria-label={`Start: ${first.label}, for ${s.topic.name}`} className="btn-chunk !px-4 !py-2 !text-sm">
                        Start
                      </button>
                    )}
                    <button onClick={() => actions.onOpenTopic(s.topic.id)} aria-label={`See steps for ${s.topic.name}`} className="inline-flex min-h-11 items-center rounded-full bg-[color:var(--m-track)] px-4 text-sm font-semibold hover:brightness-95">
                      See steps
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      </div>

      <section aria-labelledby="pg-topics" className="m-detail-content min-w-0">
        <div className="mb-1 flex flex-wrap items-baseline justify-between gap-3">
          <h2 id="pg-topics" className="m-section-title">
            All topics
          </h2>
          <div role="group" aria-label="Sort topics" className="flex gap-1 text-sm">
            {(["weakest", "spec"] as const).map((k) => (
              <button
                key={k}
                onClick={() => setSort(k)}
                aria-pressed={sort === k}
                className={`min-h-9 rounded-full px-3 font-medium ${sort === k ? "bg-primary/10 text-[color:var(--m-heading)]" : "text-[color:var(--m-muted)] hover:text-[color:var(--m-text)]"}`}
              >
                {k === "weakest" ? "Weakest first" : "Course order"}
              </button>
            ))}
          </div>
        </div>
        <label className="mb-2 flex items-center gap-2 text-sm font-semibold text-[color:var(--m-muted)] sm:hidden">
          Show
          <select value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)} className="min-h-11 min-w-0 flex-1 rounded-lg border-2 border-[color:var(--m-field)] bg-[color:var(--m-surface)] px-2 font-medium text-[color:var(--m-text)]">
            {([["all", "All topics"], ["needs", "Needs work"], ["getting", "Getting there"], ["strong", "Strong"], ["due", "Worth a refresh"], ["none", "Not started"]] as [typeof filter, string][]).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <div role="group" aria-label="Show topics" className="mb-2 hidden flex-wrap gap-1.5 sm:flex">
          {([["all", "All"], ["needs", "Needs work"], ["getting", "Getting there"], ["strong", "Strong"], ["due", "Worth a refresh"], ["none", "Not started"]] as [typeof filter, string][]).map(([k, label]) => (
            <button key={k} onClick={() => setFilter(k)} aria-pressed={filter === k} className={`min-h-9 rounded-full px-3.5 text-xs font-semibold ${filter === k ? "bg-primary text-white" : "bg-[color:var(--m-track)] text-[color:var(--m-heading)] hover:brightness-95"}`}>
              {label}
            </button>
          ))}
        </div>
        {sort === "weakest" ? (
          <>
            {practised.length > 0 ? (
              <ul className={`divide-y border-y ${rule} divide-[color:var(--m-border)]`}>
                {practised.map((s) => (
                  <TopicRow key={s.topic.id} s={s} actions={actions} showUnit />
                ))}
              </ul>
            ) : (
              <p className={`border-y py-4 text-[15px] text-[color:var(--m-muted)] ${rule}`}>{filter === "all" ? "No topics practised yet." : "No topics match this filter."}</p>
            )}
            {untouched.length > 0 && (
              <details className="mt-3">
                <summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold text-[color:var(--m-accent-text)] underline-offset-4 hover:underline">
                  Not started yet ({untouched.length} topics)
                </summary>
                <ul className={`divide-y border-y ${rule} divide-[color:var(--m-border)]`}>
                  {untouched.map((s) => (
                    <TopicRow key={s.topic.id} s={s} actions={actions} showUnit />
                  ))}
                </ul>
              </details>
            )}
          </>
        ) : (
          <div className="space-y-2">
            {units.filter((u) => u.topics.some(keep)).map((u) => (
              <details key={u.unit} open={u.n > 0 && units.length <= 6} className={`group border-t ${rule}`}>
                <summary className="flex min-h-12 cursor-pointer flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 py-2.5">
                  <span className="flex items-baseline gap-2 font-semibold leading-snug text-[color:var(--m-heading)]"><span aria-hidden className="inline-block text-xs text-[color:var(--m-muted)] transition-transform group-open:rotate-90">▶</span>{u.unit}</span>
                  <span className="text-sm text-[color:var(--m-muted)]">
                    <span className={u.state === "needs" ? "font-semibold text-[color:var(--m-bad)]" : u.state === "strong" ? "font-semibold text-[color:var(--m-good)]" : "font-semibold text-[color:var(--m-text)]"}>{STATE_LABEL[u.state]}</span>
                    {u.pct !== null ? ` ${u.pct}%` : ""} · {u.started} of {u.topics.length} topics started
                  </span>
                </summary>
                <ul className={`divide-y border-t ${rule} divide-[color:var(--m-border)]`}>
                  {u.topics.filter(keep).map((s) => (
                    <TopicRow key={s.topic.id} s={s} actions={actions} />
                  ))}
                </ul>
              </details>
            ))}
          </div>
        )}
        <p className="mt-3 text-xs text-[color:var(--m-muted)]">
          A topic needs 3 results before it gets a label. Practice and paper answers count most; quick games count less.
          {selfN > 0 ? ` ${selfN} of your ${total} results ${selfN === 1 ? "was" : "were"} marked by you, so they are only as accurate as your marking.` : ""} Everything is stored on this device only.
        </p>
        {total > 0 &&
          (confirmClear ? (
            <p className="mt-2 text-sm">
              Clear all progress on this device?{" "}
              <button
                onClick={() => {
                  clearEvidence();
                  refresh();
                  setConfirmClear(false);
                }}
                className="font-semibold text-[color:var(--m-bad)] underline underline-offset-4"
              >
                Yes, clear it
              </button>{" "}
              <button onClick={() => setConfirmClear(false)} className="font-semibold underline underline-offset-4">
                Keep it
              </button>
            </p>
          ) : (
            <button onClick={() => setConfirmClear(true)} className="mt-2 min-h-9 text-xs font-semibold text-[color:var(--m-muted)] underline underline-offset-4 hover:text-[color:var(--m-text)]">
              Clear my progress
            </button>
          ))}
      </section>
    </div>
  );
}
