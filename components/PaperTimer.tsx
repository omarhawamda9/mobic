"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const fmt = (ms: number) => {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${h ? `${h}:${String(m).padStart(2, "0")}` : m}:${String(s).padStart(2, "0")}`;
};
const words = (ms: number) => {
  const m = Math.round(ms / 60000);
  return m === 1 ? "1 minute" : `${m} minutes`;
};

/**
 * Countdown for a generated paper. Uses the clock rather than counting ticks, so it stays right if the tab sleeps.
 * The running time is not announced every second; milestones (half way, 10, 5 and 1 minutes, time up) are.
 */
export default function PaperTimer({
  baseMinutes,
  extraPercent,
  resetKey,
}: {
  baseMinutes: number;
  extraPercent: number;
  /** Changing this starts a fresh timer (a new paper). */
  resetKey: string;
}) {
  const total = Math.round(baseMinutes * (1 + extraPercent / 100)) * 60000;
  const [remaining, setRemaining] = useState(total);
  const [running, setRunning] = useState(false);
  const [message, setMessage] = useState("");
  const endAt = useRef(0);
  const said = useRef<Set<string>>(new Set());

  const reset = useCallback(() => {
    setRunning(false);
    setRemaining(total);
    setMessage("");
    said.current = new Set();
  }, [total]);

  useEffect(() => {
    reset();
  }, [resetKey, total, reset]);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      const left = endAt.current - Date.now();
      if (left <= 0) {
        setRemaining(0);
        setRunning(false);
        setMessage("Time is up. Stop writing.");
        return;
      }
      setRemaining(left);
      const marks: [string, number, string][] = [
        ["half", total / 2, "Half of the time has gone."],
        ["10", 10 * 60000, "10 minutes left."],
        ["5", 5 * 60000, "5 minutes left."],
        ["1", 60000, "1 minute left."],
      ];
      for (const [k, at, text] of marks) {
        if (left <= at && !said.current.has(k) && at < total) {
          said.current.add(k);
          setMessage(text);
        }
      }
    }, 500);
    return () => window.clearInterval(id);
  }, [running, total]);

  const start = () => {
    endAt.current = Date.now() + remaining;
    setRunning(true);
    setMessage(remaining === total ? `Timer started: ${words(total)}.` : "Timer resumed.");
  };
  const pause = () => {
    setRemaining(Math.max(0, endAt.current - Date.now()));
    setRunning(false);
    setMessage("Timer paused.");
  };

  const pct = total ? Math.max(0, Math.min(100, (remaining / total) * 100)) : 0;
  const over = remaining <= 0;
  const low = !over && remaining <= 5 * 60000;
  const btn =
    "inline-flex min-h-9 cursor-pointer items-center justify-center rounded-lg border-2 px-4 py-1.5 text-sm font-semibold transition";

  return (
    <section
      aria-label="Paper timer"
      className="mx-auto mb-5 max-w-3xl rounded-2xl border-2 border-[color:var(--m-field)] bg-[color:var(--m-surface)] p-4 print:hidden"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-sm font-semibold text-[color:var(--m-heading)]">Paper timer</div>
          <div className="text-xs text-[color:var(--m-muted)]">
            {words(total)}
            {extraPercent ? ` (includes ${extraPercent}% extra time)` : ""}
          </div>
        </div>
        <div
          role="timer"
          aria-label="Time remaining"
          className={`font-display text-4xl font-bold tabular-nums ${over ? "text-[color:var(--m-bad)]" : low ? "text-[color:var(--m-bad)]" : "text-[color:var(--m-heading)]"}`}
        >
          {fmt(remaining)}
        </div>
        <div className="flex gap-2">
          {running ? (
            <button type="button" onClick={pause} className={`${btn} border-[color:var(--m-field)] text-[color:var(--m-text)] hover:border-primary-light`}>
              Pause
            </button>
          ) : (
            <button
              type="button"
              onClick={start}
              disabled={over}
              className={`${btn} border-primary bg-primary text-white hover:brightness-90 disabled:cursor-not-allowed disabled:opacity-50`}
            >
              {remaining === total ? "Start timer" : "Resume"}
            </button>
          )}
          <button type="button" onClick={reset} className={`${btn} border-[color:var(--m-field)] text-[color:var(--m-text)] hover:border-primary-light`}>
            Reset
          </button>
        </div>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-[color:var(--m-track)]" aria-hidden>
        <div className={`h-full rounded-full ${over || low ? "bg-[color:var(--m-bad)]" : "bg-primary"}`} style={{ width: `${pct}%` }} />
      </div>
      <p role="status" aria-live="polite" className={message ? "mt-2 text-sm font-medium text-[color:var(--m-text)]" : "sr-only"}>
        {message}
      </p>
    </section>
  );
}
