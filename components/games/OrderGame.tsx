"use client";

import { useEffect, useRef, useState } from "react";
import GameShell, { useBackLabel, btn2, Loading, Result, useContent } from "./GameShell";
import { forTopic, loadSequences, shuffled, type Sequence } from "@/lib/gameContent";
import { recordEvidence } from "@/lib/evidence";
import { submitBest, getBest } from "@/lib/gameStats";
import type { GameProps } from "./GameHost";

type Row = { id: number; text: string };

const mix = (steps: string[]): Row[] => {
  const rows = steps.map((text, id) => ({ id, text }));
  let out = shuffled(rows);
  for (let i = 0; i < 5 && out.every((r, k) => r.id === k); i++) out = shuffled(rows);
  return out;
};

export default function OrderGame({ subject, courseName, onClose, onAskAI, topicId }: GameProps) {
  const backLabel = useBackLabel();
  const { data: all, failed } = useContent(() => loadSequences(subject), subject);
  const [rounds, setRounds] = useState<Sequence[]>([]);
  const [i, setI] = useState(0);
  const [rows, setRows] = useState<Row[]>([]);
  const [checked, setChecked] = useState(false);
  const [scores, setScores] = useState<{ right: number; total: number; title: string }[]>([]);
  const [say, setSay] = useState("");
  const focusKey = useRef<string | null>(null);
  const listRef = useRef<HTMLOListElement>(null);

  const begin = () => {
    if (!all) return;
    const r = shuffled(forTopic(all, topicId, 1, subject).items).slice(0, 5);
    setRounds(r);
    setI(0);
    setRows(mix(r[0].steps));
    setChecked(false);
    setScores([]);
    setSay("");
  };
  useEffect(begin, [all, topicId]); // eslint-disable-line react-hooks/exhaustive-deps

  // keep keyboard focus on the button that was just used, even though the row moved
  useEffect(() => {
    if (focusKey.current) {
      listRef.current?.querySelector<HTMLButtonElement>(`[data-key="${focusKey.current}"]`)?.focus();
      focusKey.current = null;
    }
  }, [rows]);

  const move = (idx: number, dir: -1 | 1) => {
    const to = idx + dir;
    if (to < 0 || to >= rows.length || checked) return;
    const next = rows.slice();
    [next[idx], next[to]] = [next[to], next[idx]];
    focusKey.current = `${rows[idx].id}-${dir === -1 ? "up" : "down"}`;
    setRows(next);
    setSay(`Moved to position ${to + 1} of ${rows.length}.`);
  };

  const done = rounds.length > 0 && i >= rounds.length;
  const current = rounds[i];
  const right = checked ? rows.filter((r, k) => r.id === k).length : 0;

  const check = () => {
    setChecked(true);
    const got = rows.filter((r, k) => r.id === k).length;
    setScores((s) => [...s, { right: got, total: rows.length, title: current.title }]);
    recordEvidence({ subject, topic: current.topic, src: "order", got, max: rows.length });
    setSay("Checked.");
  };
  const next = () => {
    const ni = i + 1;
    setI(ni);
    setChecked(false);
    setSay("");
    if (ni < rounds.length) setRows(mix(rounds[ni].steps));
    else submitBest("order", subject, Math.round((scores.reduce((a, s) => a + s.right, 0) / scores.reduce((a, s) => a + s.total, 0)) * 100));
  };

  const totalRight = scores.reduce((a, s) => a + s.right, 0);
  const totalAll = scores.reduce((a, s) => a + s.total, 0);
  const weak = scores.filter((s) => s.right < s.total);

  return (
    <GameShell title="Order the Steps" course={courseName} onClose={onClose}>
      {!all ? (
        <Loading failed={failed} what="processes" />
      ) : done ? (
        <Result headline={`${totalRight} of ${totalAll} steps in the right place`} detail={`Best: ${getBest("order", subject) ?? 0}%`}>
          <ul className="mt-4 divide-y divide-[color:var(--m-border)] border-y border-[color:var(--m-border)]">
            {scores.map((s) => (
              <li key={s.title} className="flex justify-between gap-4 py-2 text-[15px]">
                <span>{s.title}</span>
                <span className="shrink-0 tabular-nums text-[color:var(--m-muted)]">
                  {s.right}/{s.total}
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex flex-wrap gap-3">
            <button onClick={begin} className="btn-chunk">
              Play again
            </button>
            {weak.length > 0 && onAskAI && (
              <button onClick={() => onAskAI(`Walk me through these processes step by step, because I got the order wrong: ${weak.map((w) => w.title).join("; ")}.`)} className={btn2}>
                Ask the tutor to explain
              </button>
            )}
            <button onClick={onClose} className={btn2}>
              {backLabel}
            </button>
          </div>
        </Result>
      ) : (
        current && (
          <>
            <p className="mt-1 text-[15px] text-[color:var(--m-muted)]">
              Process {i + 1} of {rounds.length}. Use the arrows to move each step to where it belongs.
            </p>
            <h2 className="mt-4 text-xl font-bold text-[color:var(--m-heading)]">{current.title}</h2>
            <ol ref={listRef} className="mt-2 divide-y divide-[color:var(--m-border)] border-y border-[color:var(--m-border)]">
              {rows.map((r, k) => {
                const ok = checked && r.id === k;
                const bad = checked && r.id !== k;
                return (
                  <li key={r.id} className={`flex items-center gap-3 py-2 pl-2 ${ok ? "bg-[color:var(--m-good-bg,transparent)]" : ""}`}>
                    <span className="w-6 shrink-0 text-right text-sm font-semibold tabular-nums text-[color:var(--m-muted)]" aria-hidden>
                      {k + 1}
                    </span>
                    <span className="min-w-0 flex-1 text-[15px] leading-snug text-[color:var(--m-text)]">
                      {r.text}
                      {checked && (
                        <span className={`mt-0.5 block text-xs font-semibold ${ok ? "text-[color:var(--m-good)]" : "text-[color:var(--m-bad)]"}`}>
                          {ok ? "Correct place" : `Belongs at step ${r.id + 1}`}
                        </span>
                      )}
                    </span>
                    {!checked && (
                      <span className="flex shrink-0 flex-col gap-1">
                        <button
                          data-key={`${r.id}-up`}
                          onClick={() => move(k, -1)}
                          disabled={k === 0}
                          aria-label={`Move up: ${r.text}`}
                          className="flex h-11 w-11 items-center justify-center rounded-full bg-[color:var(--m-track)] text-[color:var(--m-text)] hover:brightness-95 disabled:opacity-30"
                        >
                          <span aria-hidden>▲</span>
                        </button>
                        <button
                          data-key={`${r.id}-down`}
                          onClick={() => move(k, 1)}
                          disabled={k === rows.length - 1}
                          aria-label={`Move down: ${r.text}`}
                          className="flex h-11 w-11 items-center justify-center rounded-full bg-[color:var(--m-track)] text-[color:var(--m-text)] hover:brightness-95 disabled:opacity-30"
                        >
                          <span aria-hidden>▼</span>
                        </button>
                      </span>
                    )}
                    {bad && null}
                  </li>
                );
              })}
            </ol>
            <p role="status" aria-live="polite" className="sr-only">
              {say}
            </p>
            {checked && (
              <p className="mt-3 text-[15px] font-semibold text-[color:var(--m-heading)]">
                {right} of {rows.length} in the right place.
              </p>
            )}
            <div className="mt-4 flex flex-wrap gap-3">
              {!checked ? (
                <button onClick={check} className="btn-chunk">
                  Check order
                </button>
              ) : (
                <button onClick={next} className="btn-chunk">
                  {i + 1 < rounds.length ? "Next process" : "See results"}
                </button>
              )}
            </div>
          </>
        )
      )}
    </GameShell>
  );
}
