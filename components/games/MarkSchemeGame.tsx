"use client";
import { useRound } from "./useRound";

import { useEffect, useState } from "react";
import GameShell, { RoundMeter, useBackLabel, btn2, Loading, Result, useContent } from "./GameShell";
import Md from "./Md";
import { scopeText, shuffled, type Scope } from "@/lib/gameContent";
import { loadQuestions, type PaperQuestion } from "@/lib/content";
import { getBest, submitBest } from "@/lib/gameStats";
import { recordEvidence } from "@/lib/evidence";
import { getTopic, siblingIds } from "@/lib/topics";
import type { GameProps } from "./GameHost";

const ROUNDS = 5;

type Opt = { id: string; text: string; correct: boolean };
type Round = { q: PaperQuestion; opts: Opt[] };

/** Takes the "(1)" mark tags off a marking point so it reads as a plain statement. */
const clean = (s: string) =>
  s
    .replace(/\s*\(\d+\)\s*/g, " ")
    .replace(/\s+([.,;:])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();

function buildRounds(bank: PaperQuestion[], year: number, decoyBank: PaperQuestion[] = bank): Round[] {
  const usable = bank.filter(
    (q) => q.year <= year && !q.diagram && q.question.length < 520 && q.markScheme.length >= 2 && q.markScheme.length <= 6 && q.markScheme.every((m) => clean(m).length > 3 && clean(m).length < 230),
  );
  const picks = shuffled(usable).slice(0, ROUNDS);
  return picks.map((q) => {
    const correct = q.markScheme.map(clean);
    const need = Math.min(4, Math.max(2, correct.length));
    const decoyPool = decoyBank === bank ? usable : decoyBank.filter((o) => o.year <= year && !o.diagram && o.markScheme.length >= 2 && o.markScheme.length <= 6);
    const same = shuffled(decoyPool.filter((o) => o.id !== q.id && o.topic === q.topic)).flatMap((o) => o.markScheme.map(clean));
    const any = shuffled(decoyPool.filter((o) => o.id !== q.id)).flatMap((o) => o.markScheme.map(clean));
    const decoys: string[] = [];
    for (const d of [...same, ...any]) {
      if (decoys.length >= need) break;
      if (!correct.includes(d) && !decoys.includes(d)) decoys.push(d);
    }
    const opts = shuffled([
      ...correct.map((text, i) => ({ id: `c${i}`, text, correct: true })),
      ...decoys.map((text, i) => ({ id: `d${i}`, text, correct: false })),
    ]);
    return { q, opts };
  });
}

export default function MarkSchemeGame({ subject, year, courseName, onClose, onAskAI, topicId }: GameProps) {
  const backLabel = useBackLabel();
  const { data: bank, failed } = useContent(() => loadQuestions(subject), subject);
  const [rounds, setRounds] = useState<Round[]>([]);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<string[]>([]);
  const [checked, setChecked] = useState(false);
  const [scope, setScope] = useState<Scope>("all");
  const [log, setLog] = useState<{ earned: number; max: number; missed: string; q: string }[]>([]);

  const begin = () => {
    if (!bank) return;
    const t = topicId ? getTopic(subject, topicId) : undefined;
    const eligible = bank.filter(q => !q.optIn || q.topic === t?.name);
    let pool = eligible;
    let sc: Scope = "all";
    if (t) {
      const own = bank.filter((q) => q.topic === t.name);
      const names = new Set(siblingIds(subject, t.id).map((id) => getTopic(subject, id)?.name));
      const unit = bank.filter((q) => names.has(q.topic));
      if (own.length >= 4) [pool, sc] = [own, "topic"];
      else if (unit.length >= 4) [pool, sc] = [unit, "unit"];
      else sc = "course";
    }
    setScope(sc);
    const rounds = buildRounds(pool, year, eligible);
    setRounds(rounds);
    setI(0);
    setPicked([]);
    setChecked(false);
    setLog([]);
  };
  useRound("markscheme", subject, topicId, !!bank, () => ({rounds, i, picked, checked, scope, log}), data => {
    if (!data) return begin();
    setRounds(data.rounds);
    setI(data.i);
    setPicked(data.picked);
    setChecked(data.checked);
    setScope(data.scope);
    setLog(data.log);
  });

  const r = rounds[i];
  const over = rounds.length > 0 && i >= rounds.length;
  const correctCount = r ? r.opts.filter((o) => o.correct).length : 0;
  const hits = r ? r.opts.filter((o) => o.correct && picked.includes(o.id)).length : 0;
  const wrongs = r ? r.opts.filter((o) => !o.correct && picked.includes(o.id)).length : 0;
  const earned = Math.max(0, hits - wrongs);

  const toggle = (id: string) => {
    if (checked) return;
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  };
  const check = () => {
    setChecked(true);
    const missed = r.opts.filter((o) => o.correct && !picked.includes(o.id)).map((o) => o.text);
    setLog((l) => [...l, { earned, max: correctCount, missed: missed.join(" / "), q: r.q.question.slice(0, 160) }]);
    recordEvidence({ subject, topic: r.q.topic, src: "markscheme", got: earned, max: correctCount });
  };
  const next = () => {
    const ni = i + 1;
    setI(ni);
    setPicked([]);
    setChecked(false);
    if (ni >= rounds.length) {
      const t = log.reduce((a, x) => a + x.earned, 0);
      const m = log.reduce((a, x) => a + x.max, 0);
      submitBest("markscheme", subject, m ? Math.round((t / m) * 100) : 0);
    }
  };

  const total = log.reduce((a, x) => a + x.earned, 0);
  const max = log.reduce((a, x) => a + x.max, 0);
  const slipped = log.filter((x) => x.earned < x.max);

  return (
    <GameShell subject={subject} game="markscheme" title="Mark Scheme Match" course={courseName} onClose={onClose}>
      {!bank ? (
        <Loading failed={failed} what="questions" />
      ) : rounds.length === 0 ? (
        <p className="mt-6 text-[15px] text-[color:var(--m-muted)]">There aren&apos;t enough questions with mark schemes for this course yet.</p>
      ) : over ? (
        <Result headline={`${total} of ${max} marking points`} detail={`Best: ${getBest("markscheme", subject) ?? 0}%. Picking a wrong point cancels out a right one, just like losing a mark for contradicting yourself.`}>
          <div className="mt-4 flex flex-wrap gap-3">
            <button onClick={begin} className="btn-chunk">
              Play again
            </button>
            {slipped.length > 0 && onAskAI && (
              <button
                onClick={() => onAskAI(`I missed marking points on these exam questions. For each, tell me what the examiner wanted and how to phrase it:\n${slipped.map((s, n) => `${n + 1}. ${s.q} (missed: ${s.missed})`).join("\n")}`)}
                className={btn2}
              >
                Ask the tutor about what I missed
              </button>
            )}
            <button onClick={onClose} className={btn2}>
              {backLabel}
            </button>
          </div>
        </Result>
      ) : (
        r && (
          <>
            <p className="mt-1 text-[15px] text-[color:var(--m-muted)]">
              Question {i + 1} of {rounds.length}. Select the statements that would earn marks.
              {scope !== "all" ? ` ${scopeText(subject, topicId, scope, "Questions")}` : ""}
            </p>
            <RoundMeter count={rounds.length} filled={i + 1} />
            <div className="mt-4 border-y border-[color:var(--m-border)] py-4 text-[17px] text-[color:var(--m-heading)]">
              <Md>{r.q.question}</Md>
            </div>
            <h2 id="ms-opts" className="mt-4 text-sm font-semibold text-[color:var(--m-muted)]">
              {correctCount} of these {r.opts.length} statements earn marks · {picked.length} selected
            </h2>
            <ul aria-labelledby="ms-opts" className="mt-2 space-y-2">
              {r.opts.map((o) => {
                const on = picked.includes(o.id);
                const state = !checked ? "" : o.correct ? (on ? "Earns a mark" : "Missed: earns a mark") : on ? "Not a marking point" : "";
                return (
                  <li key={o.id}>
                    <button
                      role="checkbox"
                      aria-checked={on}
                      data-result={checked && on ? (o.correct ? "good" : "bad") : undefined}
                      onClick={() => toggle(o.id)}
                      className={`flex w-full items-start gap-3 rounded-xl border p-4 text-left text-[15px] leading-snug transition ${
                        checked
                          ? o.correct
                            ? "border-[color:var(--m-good)] bg-[color:var(--m-good-bg)]"
                            : on
                              ? "border-[color:var(--m-bad)] bg-[color:var(--m-error-bg)]"
                              : "border-[color:var(--m-border)] opacity-70"
                          : on
                            ? "border-primary bg-primary/10 ring-1 ring-primary/40"
                            : "border-[color:var(--m-field)] bg-[color:var(--m-surface)] hover:border-primary"
                      }`}
                    >
                      <span aria-hidden className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 text-xs font-bold ${on ? "border-primary bg-primary text-white" : "border-[color:var(--m-field)]"}`}>
                        {on ? "✓" : ""}
                      </span>
                      <span className="min-w-0 flex-1">
                        <Md>{o.text}</Md>
                        {state && <span className={`mt-1 block text-xs font-semibold ${o.correct ? "text-[color:var(--m-good)]" : "text-[color:var(--m-bad)]"}`}>{state}</span>}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              {!checked ? (
                <button onClick={check} disabled={picked.length === 0} className="btn-chunk disabled:opacity-40">
                  Check my answer
                </button>
              ) : (
                <>
                  <p role="status" className="w-full text-[15px] font-semibold text-[color:var(--m-heading)]">
                    You found {hits} of {correctCount}
                    {wrongs > 0 ? ` and picked ${wrongs} that ${wrongs === 1 ? "doesn't" : "don't"} earn marks` : ""}. Score for this question: {earned}.
                  </p>
                  <button onClick={next} className="btn-chunk">
                    {i + 1 < rounds.length ? "Next question" : "See results"}
                  </button>
                </>
              )}
            </div>
          </>
        )
      )}
    </GameShell>
  );
}
