"use client";

import { useEffect, useMemo, useState } from "react";
import GameShell, { useBackLabel, btn2, Loading, Result, useContent } from "./GameShell";
import { loadGlossary, seededRng, shuffled, type Term } from "@/lib/gameContent";
import { dailyStreak, getDaily, saveDaily, todayKey } from "@/lib/gameStats";
import { recordEvidence } from "@/lib/evidence";
import type { GameProps } from "./GameHost";

const N = 5;

type Q = { kind: "term" | "def"; prompt: string; options: string[]; answer: number; topic?: string };

/** Same course + same date = same five questions for everyone. */
export function buildDaily(terms: Term[], subject: string, day: string): Q[] {
  const rng = seededRng(`${day}|${subject}`);
  const picks = shuffled(terms, rng).slice(0, N);
  return picks.map((t, i) => {
    const kind = i % 2 === 0 ? "term" : "def"; // 3 "what is this term?" and 2 "which definition is right?"
    const others = shuffled(terms.filter((o) => o.term !== t.term), rng).slice(0, 3);
    const opts = shuffled([t, ...others], rng);
    return kind === "term"
      ? { kind, prompt: t.definition, options: opts.map((o) => o.term), answer: opts.indexOf(t), topic: t.topic }
      : { kind, prompt: t.term, options: opts.map((o) => o.definition), answer: opts.indexOf(t), topic: t.topic };
  });
}

const dayLabel = (day: string) => new Date(day + "T12:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short" });

export default function DailyGame({ subject, courseName, subjectName, onClose }: GameProps) {
  const backLabel = useBackLabel();
  const { data: terms, failed } = useContent(() => loadGlossary(subject), subject);
  const day = todayKey();
  const [i, setI] = useState(0);
  const [chosen, setChosen] = useState<number | null>(null);
  const [marks, setMarks] = useState<boolean[]>([]);
  const [prior, setPrior] = useState<{ score: number; marks: boolean[] } | null>(null);
  const [streak, setStreak] = useState(0);
  const [copied, setCopied] = useState<"" | "yes" | "no">("");

  const qs = useMemo(() => (terms ? buildDaily(terms, subject, day) : []), [terms, subject, day]);
  useEffect(() => {
    setPrior(getDaily(subject, day));
    setStreak(dailyStreak());
  }, [subject, day]);

  const finished = prior ?? (marks.length === N ? { score: marks.filter(Boolean).length, marks } : null);

  const choose = (k: number) => {
    if (chosen !== null) return;
    setChosen(k);
  };
  const next = () => {
    const ok = chosen === qs[i].answer;
    const m = [...marks, ok];
    setMarks(m);
    setChosen(null);
    if (m.length === N) {
      const score = m.filter(Boolean).length;
      saveDaily(subject, score, m, day);
      recordEvidence(qs.map((q, k) => ({ subject, topic: q.topic, src: "daily" as const, got: m[k] ? 1 : 0, max: 1, ref: `daily:${day}:${subject}:${k}` })));
      setPrior({ score, marks: m });
      setStreak(dailyStreak());
    } else setI(i + 1);
  };

  const shareText = finished
    ? `Mobic Daily · ${dayLabel(day)} · ${subjectName}\n${finished.marks.map((m) => (m ? "🟩" : "🟥")).join("")} ${finished.score}/${N}${streak > 1 ? `\n${streak} day streak` : ""}`
    : "";
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied("yes");
    } catch {
      setCopied("no");
    }
  };

  const q = qs[i];
  return (
    <GameShell title="Daily Challenge" course={courseName} onClose={onClose}>
      {!terms ? (
        <Loading failed={failed} what="today's questions" />
      ) : finished ? (
        <Result headline={`${finished.score} out of ${N} today`} detail={streak > 0 ? `${streak} day streak. Come back tomorrow for a new set.` : "Come back tomorrow for a new set."}>
          <ol className="mt-4 divide-y divide-[color:var(--m-border)] border-y border-[color:var(--m-border)]" aria-label="Your answers">
            {finished.marks.map((m, k) => (
              <li key={k} className="flex items-center justify-between py-2 text-[15px]">
                <span>Question {k + 1}</span>
                <span className={`font-semibold ${m ? "text-[color:var(--m-good)]" : "text-[color:var(--m-bad)]"}`}>{m ? "✓ Correct" : "✗ Wrong"}</span>
              </li>
            ))}
          </ol>
          <pre className="mt-4 whitespace-pre-wrap rounded-lg border border-[color:var(--m-border)] bg-[color:var(--m-surface)] p-3 font-sans text-[15px] text-[color:var(--m-text)]">{shareText}</pre>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button onClick={copy} className="btn-chunk">
              Copy to share
            </button>
            <button onClick={onClose} className={btn2}>
              {backLabel}
            </button>
            <span role="status" className="text-sm text-[color:var(--m-muted)]">
              {copied === "yes" ? "Copied." : copied === "no" ? "Couldn't copy. Select the text above instead." : ""}
            </span>
          </div>
        </Result>
      ) : (
        q && (
          <>
            <p className="mt-1 text-[15px] text-[color:var(--m-muted)]">
              Question {i + 1} of {N} · {dayLabel(day)}
              {streak > 0 ? ` · ${streak} day streak` : ""}
            </p>
            <h2 id="dq" className="mt-4 text-xs font-semibold uppercase tracking-wide text-[color:var(--m-muted)]">
              {q.kind === "term" ? "Which term is described?" : "Which definition is right?"}
            </h2>
            <p className="mt-1 text-[19px] font-semibold leading-snug text-[color:var(--m-heading)]">{q.prompt}</p>
            <ul aria-labelledby="dq" className="mt-4 space-y-2">
              {q.options.map((o, k) => {
                const done = chosen !== null;
                const right = k === q.answer;
                const mine = chosen === k;
                return (
                  <li key={k}>
                    <button
                      onClick={() => choose(k)}
                      aria-disabled={done}
                      className={`flex w-full items-start gap-3 rounded-lg border-2 p-3 text-left text-[15px] leading-snug transition ${
                        done
                          ? right
                            ? "border-[color:var(--m-good)] bg-[color:var(--m-surface)]"
                            : mine
                              ? "border-[color:var(--m-bad)] bg-[color:var(--m-error-bg)]"
                              : "border-[color:var(--m-border)] opacity-70"
                          : "border-[color:var(--m-field)] bg-[color:var(--m-surface)] hover:border-primary"
                      }`}
                    >
                      <span aria-hidden className="w-5 shrink-0 font-bold text-[color:var(--m-muted)]">
                        {"ABCD"[k]}
                      </span>
                      <span className="min-w-0 flex-1">
                        {o}
                        {done && right && <span className="mt-1 block text-xs font-semibold text-[color:var(--m-good)]">Correct answer</span>}
                        {done && mine && !right && <span className="mt-1 block text-xs font-semibold text-[color:var(--m-bad)]">Your answer</span>}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            {chosen !== null && (
              <button onClick={next} className="btn-chunk mt-4">
                {i + 1 < N ? "Next question" : "See my result"}
              </button>
            )}
          </>
        )
      )}
    </GameShell>
  );
}
