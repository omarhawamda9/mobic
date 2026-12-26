"use client";
import { updateQuery } from "@/lib/routes";

import { useCallback, useEffect, useMemo, useState } from "react";
import { btn2, Loading, useContent } from "@/components/games/GameShell";
import TopicTree from "@/components/progress/TopicTree";
import { useProgress } from "@/components/progress/useProgress";
import { loadQuestions, type PaperQuestion } from "@/lib/content";
import { attemptedIds, buildQuestionSet, deleteTest, LENGTH_LABEL, lengthOf, readSaved, readTests, writeTest, type Length, type Test } from "@/lib/practice";
import { getTopic } from "@/lib/topics";
import type { Subject } from "@/types/mobic";
import PracticePlayer from "./PracticePlayer";

const COUNTS = [5, 8, 10, 15];

export interface PracticeLaunch {
  topicIds: string[];
}

/**
 * Question practice: pick topics and question length, get a test, answer one question at a time and have it marked.
 * Tests are saved, so a student can stop and resume.
 */
export default function PracticeView({
  subject,
  year,
  launch,
  onLaunched,
  onAsk,
  onOpenTopic,
}: {
  subject: Subject;
  year: 12 | 13;
  launch: PracticeLaunch | null;
  onLaunched: () => void;
  onAsk: (prompt: string) => void;
  onOpenTopic: (topicId: string) => void;
}) {
  const { data: bank, failed } = useContent(() => loadQuestions(subject), subject);
  const { units, counts } = useProgress(subject, year, true);
  const [tests, setTests] = useState<Test[]>([]);
  const [active, setActive] = useState<Test | null>(null);
  const [query] = useState(() => new URLSearchParams(location.search));
  const [picked, setPicked] = useState(() => (query.get("topics") || query.get("topic") || "").split(",").filter(id => getTopic(subject,id)));
  const [lengths, setLengths] = useState<Length[]>(() => (Object.keys(LENGTH_LABEL) as Length[]).filter(l => query.get("lengths")?.split(",").includes(l)));
  const [count, setCount] = useState(() => COUNTS.find(n => n === Number(query.get("count"))) ?? 8);
  const [savedOnly, setSavedOnly] = useState(query.has("saved"));
  const [confirm, setConfirm] = useState<string | null>(null);
  const [say, setSay] = useState("");

  const refresh = useCallback(() => setTests(readTests(subject)), [subject]);
  useEffect(() => {
    refresh();
    if (!bank || !query.has("test")) return;
    const existing = readTests(subject).find(t => t.id === query.get("test"));
    if (existing) { setActive(existing); return; }
    const ids = Array.from(new Set((query.get("questions") || "").split(","))).slice(0,15);
    const qids = ids.filter(id => bank.some(q => q.id === id && q.year <= year));
    if (!qids.length) { setSay("This test is unavailable. Choose topics to start a new one."); return; }
    // A recipient starts their own attempt. Never copy another student's answers.
    const id = crypto.randomUUID();
    setActive({id,subject,name:"Shared practice",qids,attempts:{},createdAt:Date.now(),updatedAt:Date.now()});
    updateQuery({test:id},true);
  }, [subject,year,bank,query,refresh]);

  useEffect(() => {
    if (!active && location.pathname === "/practice") {
      updateQuery({topics:picked.join(","),topic:null,lengths:lengths.join(","),count,saved:savedOnly ? 1 : null},true);
    }
  }, [picked,lengths,count,savedOnly,active]);

  const openTest = (test: Test) => {
    setActive(test);
    updateQuery({subject,year,test:test.id,questions:test.qids.join(","),item:null,review:null});
  };

  const saved = useMemo(() => readSaved(subject), [subject, active, tests]);
  const names = useMemo(() => picked.map((id) => getTopic(subject, id)?.name).filter((n): n is string => !!n), [picked, subject]);

  const available = useMemo(() => {
    if (!bank) return 0;
    return buildQuestionSet(bank, { topicNames: names, lengths, count: 9999, year, savedOnly, saved }, new Set()).length;
  }, [bank, names, lengths, year, savedOnly, saved]);

  const start = useCallback(
    (topicNames: string[], opts: { lengths?: Length[]; count?: number; savedOnly?: boolean; label?: string } = {}) => {
      if (!bank) return;
      const set = buildQuestionSet(bank, { topicNames, lengths: opts.lengths ?? [], count: opts.count ?? count, year, savedOnly: opts.savedOnly, saved: readSaved(subject) }, attemptedIds(subject));
      if (!set.length) {
        setSay("There are no questions that match. Try more topics or lengths.");
        return;
      }
      const label = opts.label ?? (topicNames.length === 1 ? topicNames[0] : topicNames.length ? `${topicNames.length} topics` : opts.savedOnly ? "Saved questions" : "All topics");
      const t: Test = { id: crypto.randomUUID(), subject, name: label, qids: set.map((q) => q.id), attempts: {}, createdAt: Date.now(), updatedAt: Date.now() };
      writeTest(t);
      refresh();
      openTest(t);
      setSay("");
    },
    [bank, count, year, subject, refresh],
  );

  // a topic page asked for practice: keep the requested scope even for small topics
  useEffect(() => {
    if (!launch || !bank) return;
    const ids = launch.topicIds;
    onLaunched();
    const topicNames = ids.map((id) => getTopic(subject, id)?.name).filter((n): n is string => !!n);
    if (topicNames.length) start(topicNames, { count: 6, label: topicNames.length === 1 ? topicNames[0] : undefined });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [launch, bank]);

  const toggle = (ids: string[], on: boolean) => setPicked((p) => (on ? Array.from(new Set([...p, ...ids])) : p.filter((x) => !ids.includes(x))));
  const toggleLength = (l: Length) => setLengths((cur) => (cur.includes(l) ? cur.filter((x) => x !== l) : [...cur, l]));

  if (!bank) return <PracticeShell><Loading failed={failed} what="questions" /></PracticeShell>;
  if (active)
    return (
      <PracticeShell>
        <PracticePlayer
          key={active.id}
          test={active}
          bank={bank}
          subject={subject}
          onChange={(t) => setActive(t)}
          onExit={() => {
            refresh();
            setActive(null);
            updateQuery({test:null,questions:null,item:null,review:null});
          }}
          onAsk={onAsk}
          onOpenTopic={onOpenTopic}
        />
      </PracticeShell>
    );

  const rule = "border-[color:var(--m-border)]";
  const fmtDate = (t: number) => new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  const summary = (t: Test) => {
    const qs = t.qids.map((id) => bank.find((q) => q.id === id)).filter((q): q is PaperQuestion => !!q);
    const got = qs.reduce((n, q) => n + (t.attempts[q.id]?.got ?? 0), 0);
    const max = qs.filter((q) => t.attempts[q.id]?.got !== undefined).reduce((n, q) => n + q.marks, 0);
    const done = qs.filter((q) => t.attempts[q.id]?.got !== undefined).length;
    return { n: qs.length, done, got, max };
  };

  const options = (
    <>
      <fieldset>
        <legend className="text-sm font-semibold text-[color:var(--m-muted)]">Question length</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {(Object.keys(LENGTH_LABEL) as Length[]).map((l) => (
            <button key={l} onClick={() => toggleLength(l)} aria-pressed={lengths.includes(l)} className={`min-h-11 rounded-xl px-3 text-sm font-medium transition-colors ${lengths.includes(l) ? "bg-primary text-white" : "bg-[color:var(--m-track)] text-[color:var(--m-heading)] hover:brightness-95"}`}>
              {LENGTH_LABEL[l]}
            </button>
          ))}
        </div>
        <p className="mt-1 text-xs text-[color:var(--m-muted)]">Leave all three off to include every length.</p>
      </fieldset>
      <div className="flex flex-wrap items-center gap-4">
        <label className="flex items-center gap-2 text-sm font-semibold text-[color:var(--m-muted)]">
          Questions
          <select value={count} onChange={(e) => setCount(Number(e.target.value))} className="min-h-11 rounded-lg border border-[color:var(--m-field)] bg-[color:var(--m-surface)] px-2 text-[color:var(--m-text)]">
            {COUNTS.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <label className={`flex min-h-11 items-center gap-2 text-sm ${saved.length ? "" : "opacity-50"}`}>
          <input type="checkbox" checked={savedOnly} disabled={!saved.length} onChange={(e) => setSavedOnly(e.target.checked)} className="h-5 w-5 accent-[rgb(var(--m-primary-rgb))]" />
          Saved questions only ({saved.length})
        </label>
      </div>
    </>
  );

  const setup = (
    <section aria-labelledby="pr-setup" className="m-test-options space-y-4 rounded-2xl bg-[color:var(--m-surface)] p-5">
      <h2 id="pr-setup" className="m-section-title">
        Build a test
      </h2>
      <p className="text-[15px] text-[color:var(--m-muted)]">
        {picked.length ? `${picked.length} ${picked.length === 1 ? "topic" : "topics"} chosen.` : "Choose topics from the list, or leave it empty for the whole course."} {available} questions match.
      </p>
      <div className="space-y-4">{options}</div>
      <div className="flex flex-wrap items-center gap-3">
        <button onClick={() => start(names, { lengths, savedOnly })} disabled={available === 0} className="btn-chunk disabled:opacity-40">
          Start test
        </button>
        {picked.length > 0 && (
          <button onClick={() => setPicked([])} className={btn2}>
            Clear topics
          </button>
        )}
        <span role="status" className="text-sm text-[color:var(--m-error-text)]">
          {say}
        </span>
      </div>
    </section>
  );

  const list = (
    <section aria-labelledby="pr-tests">
      <h2 id="pr-tests" className="mb-1 m-section-title">
        Your tests
      </h2>
      {tests.length === 0 ? (
        <p className={`border-t py-4 text-[15px] text-[color:var(--m-muted)] ${rule}`}>Tests are saved here as you work. You can pause and return at any time.</p>
      ) : (
        <ul className={`divide-y border-y ${rule} divide-[color:var(--m-border)]`}>
          {tests.map((t) => {
            const s = summary(t);
            const complete = s.done === s.n;
            return (
              <li key={t.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                <div className="min-w-0 flex-1 basis-56">
                  <p className="truncate font-semibold text-[color:var(--m-heading)]">{t.name}</p>
                  <p className="text-xs text-[color:var(--m-muted)]">
                    {fmtDate(t.updatedAt)} · {s.done} of {s.n} marked{s.done ? ` · ${s.got}/${s.max} marks` : ""}
                  </p>
                </div>
                <button onClick={() => openTest(t)} className={complete ? btn2 : "btn-chunk !px-4 !py-2 !text-sm"}>
                  {complete ? "Review marks" : "Resume test"}
                </button>
                {confirm === t.id ? (
                  <span className="text-sm">
                    <button onClick={() => (deleteTest(t.id), refresh(), setConfirm(null))} className="font-semibold text-[color:var(--m-bad)] underline underline-offset-4">
                      Delete it
                    </button>{" "}
                    <button onClick={() => setConfirm(null)} className="font-semibold underline underline-offset-4">
                      Keep
                    </button>
                  </span>
                ) : (
                  <button onClick={() => setConfirm(t.id)} aria-label={`Delete test ${t.name}`} className="min-h-11 px-2 text-xs font-semibold text-[color:var(--m-muted)] underline underline-offset-4 hover:text-[color:var(--m-text)]">
                    Delete
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );

  const startBar = (
    <div className="m-test-compact shrink-0 border-t border-[color:var(--m-divider)] pt-2">
      {say && (
        <p role="status" className="mb-2 text-[13px] text-[color:var(--m-error-text)]">
          {say}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <p aria-live="polite" className="min-w-0 flex-1 text-[13px] leading-snug text-[color:var(--m-muted)]">
          <strong className="block text-sm text-[color:var(--m-heading)]">{picked.length ? `${picked.length} ${picked.length === 1 ? "topic" : "topics"} chosen` : "Whole course"}</strong>
          {available} questions match
        </p>
        {picked.length > 0 && (
          <button onClick={() => setPicked([])} className="min-h-11 shrink-0 rounded-full px-3 text-sm font-semibold text-[color:var(--m-muted)]">
            Clear
          </button>
        )}
        <button onClick={() => start(names, { lengths, savedOnly })} disabled={available === 0} className="btn-chunk !min-h-11 shrink-0 !px-5 !py-2 !text-sm disabled:opacity-40">
          Start test
        </button>
      </div>
    </div>
  );

  return (
    <PracticeShell startBar={startBar}>
      <div className="m-practice grid min-w-0 grid-cols-1 items-start gap-7">
        <div className="m-practice-topics min-w-0">
          {/* Phone: the test options sit above the topic list, and Start is pinned to the bottom of the screen, so choosing topics never means scrolling to the end. */}
          <details className="m-test-compact mb-4 rounded-2xl bg-[color:var(--m-surface)] px-4">
            <summary className="flex min-h-12 cursor-pointer items-center justify-between gap-3 text-sm font-semibold text-[color:var(--m-heading)]">
              <span>Test options</span>
              <span className="text-xs font-normal text-[color:var(--m-muted)]">
                {count} questions · {lengths.length ? lengths.map((l) => LENGTH_LABEL[l]).join(", ") : "all lengths"}
              </span>
            </summary>
            <div className="space-y-5 pb-4 pt-1">{options}</div>
          </details>
          <h2 className="mb-2 text-sm font-semibold text-[color:var(--m-muted)]">Topics</h2>
          <TopicTree key={subject} units={units} mode="multi" selected={picked} onToggle={toggle} counts={counts} countLabel="questions" heading="Choose topics to practise" />
        </div>
        <div className="min-w-0 space-y-7">
          {setup}
          {list}
        </div>
      </div>
    </PracticeShell>
  );
}

function PracticeShell({ children, startBar }: { children: React.ReactNode; startBar?: React.ReactNode }) {
  return (
    <div className={`m-page m-container ${startBar ? "flex h-full flex-col" : ""}`}>
      <div className={`space-y-5 ${startBar ? "m-test-builder min-h-0 flex-1" : ""}`}>
        <header>
          <h1 className="m-title">Practice</h1>
          <p className="mt-1 text-[15px] text-[color:var(--m-muted)]">Choose your topics and answer one exam question at a time. Marks feed into Progress.</p>
        </header>
        {children}
      </div>
      {startBar}
    </div>
  );
}
