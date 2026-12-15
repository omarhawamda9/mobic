"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import GameShell, { useBackLabel, btn2, Loading, Result, useContent, useReducedMotion } from "./GameShell";
import { forTopic, isCloseEnough, loadGlossary, shuffled, type Term } from "@/lib/gameContent";
import { recordEvidence } from "@/lib/evidence";
import { getBest, submitBest } from "@/lib/gameStats";
import { useAppearance } from "@/lib/appearanceContext";
import type { GameProps } from "./GameHost";

const DECK = 20;
const LIVES = 3;
const PACES = [
  { id: "relaxed", label: "Relaxed", mult: 1.7 },
  { id: "normal", label: "Normal", mult: 1 },
  { id: "fast", label: "Fast", mult: 0.75 },
] as const;

type Item = { id: number; term: Term; born: number; life: number };
type Phase = "start" | "play" | "over" | "won";

export default function GravityGame({ subject, courseName, onClose, topicId }: GameProps) {
  const backLabel = useBackLabel();
  const { data: terms, failed } = useContent(() => loadGlossary(subject), subject);
  const reduce = useReducedMotion();
  const settings = useAppearance();
  const [pace, setPace] = useState<(typeof PACES)[number]["id"]>("normal");
  const [phase, setPhase] = useState<Phase>("start");
  const [paused, setPaused] = useState(false);
  const [, force] = useState(0);
  const [typed, setTyped] = useState("");
  const [say, setSay] = useState("");
  const [lives, setLives] = useState(LIVES);
  const [score, setScore] = useState(0);
  const [solved, setSolved] = useState(0);
  const [missed, setMissed] = useState<Term[]>([]);
  const [isBest, setIsBest] = useState(false);

  // The game clock only runs while playing and not paused, so pausing never costs a life.
  const g = useRef({ clock: 0, last: 0, items: [] as Item[], queue: [] as Term[], nextId: 1, lastSpawn: -1e9, level: 1, correct: 0 });
  const input = useRef<HTMLInputElement>(null);
  const mult = (PACES.find((p) => p.id === pace)?.mult ?? 1) * (1 + (settings.extraTime ?? 0) / 100);

  const reset = useCallback(() => {
    if (!terms) return;
    g.current = { clock: 0, last: performance.now(), items: [], queue: shuffled(forTopic(terms, topicId, 5, subject).items).slice(0, DECK), nextId: 1, lastSpawn: -1e9, level: 1, correct: 0 };
    setLives(LIVES);
    setScore(0);
    setSolved(0);
    setMissed([]);
    setTyped("");
    setPaused(false);
    setIsBest(false);
    setSay("");
  }, [terms, topicId]);

  const finish = useCallback(
    (won: boolean, finalScore: number) => {
      setPhase(won ? "won" : "over");
      setIsBest(submitBest("gravity", subject, finalScore));
    },
    [subject],
  );

  // the game loop: smooth when motion is allowed, once a second when it is not
  useEffect(() => {
    if (phase !== "play" || paused) return;
    g.current.last = performance.now();
    const every = reduce ? 1000 : 100;
    const id = setInterval(() => {
      const s = g.current;
      const now = performance.now();
      s.clock += now - s.last;
      s.last = now;
      const t = s.clock / 1000;
      const life = Math.max(6, 18 * 0.94 ** (s.level - 1)) * mult;
      // items that reached the ground
      const landed = s.items.filter((it) => t - it.born >= it.life);
      if (landed.length) {
        s.items = s.items.filter((it) => !landed.includes(it));
        setMissed((m) => [...m, ...landed.map((l) => l.term)]);
        recordEvidence(landed.map((l) => ({ subject, topic: l.term.topic, src: "gravity" as const, got: 0, max: 1 })));
        setSay(`Too slow. The term was ${landed.map((l) => l.term.term).join(" and ")}.`);
        setLives((n) => {
          const left = n - landed.length;
          if (left <= 0) setTimeout(() => finish(false, scoreRef.current), 0);
          return left;
        });
      }
      // spawn
      const max = s.level >= 3 ? 2 : 1;
      if (s.queue.length && s.items.length < max && t - s.lastSpawn > life * 0.45) {
        const term = s.queue.shift()!;
        s.items.push({ id: s.nextId++, term, born: t, life });
        s.lastSpawn = t;
        setSay(`New definition: ${term.definition}`);
      }
      if (!s.queue.length && !s.items.length) setTimeout(() => finish(true, scoreRef.current), 0);
      force((n) => n + 1);
    }, every);
    return () => clearInterval(id);
  }, [phase, paused, reduce, mult, finish, subject]);

  const scoreRef = useRef(0);
  useEffect(() => {
    scoreRef.current = score;
  }, [score]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const s = g.current;
    const hit = [...s.items].sort((a, b) => a.born + a.life - (b.born + b.life)).find((it) => isCloseEnough(typed, it.term.term));
    if (!hit) {
      if (typed.trim()) setSay("Not quite. Try again.");
      return;
    }
    const left = hit.life - (s.clock / 1000 - hit.born);
    const gained = 10 + Math.round(Math.max(0, left));
    s.items = s.items.filter((it) => it !== hit);
    s.correct++;
    recordEvidence({ subject, topic: hit.term.topic, src: "gravity", got: 1, max: 1 });
    if (s.correct % 5 === 0) s.level++;
    setScore((n) => n + gained);
    setSolved(s.correct);
    setSay(`Correct: ${hit.term.term}. Plus ${gained} points.`);
    setTyped("");
    force((n) => n + 1);
  };

  const start = () => {
    reset();
    setPhase("play");
    setTimeout(() => input.current?.focus(), 50);
  };

  const s = g.current;
  const t = s.clock / 1000;
  const best = getBest("gravity", subject);
  const AREA = 288;
  const CARD = 84;

  return (
    <GameShell title="Gravity" course={courseName} onClose={onClose}>
      {!terms ? (
        <Loading failed={failed} what="terms" />
      ) : phase === "start" ? (
        <>
          <p className="mt-1 text-[15px] text-[color:var(--m-muted)]">
            A definition falls towards the ground. Type the key term it describes and press Enter before it lands. You have {LIVES} lives and {DECK} terms to clear.
          </p>
          <fieldset className="mt-5">
            <legend className="text-sm font-semibold text-[color:var(--m-muted)]">How fast should they fall?</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {PACES.map((p) => (
                <button
                  key={p.id}
                  aria-pressed={pace === p.id}
                  onClick={() => setPace(p.id)}
                  className={`min-h-11 rounded-full px-4 text-sm font-medium ${pace === p.id ? "bg-primary text-white" : "bg-[color:var(--m-track)] text-[color:var(--m-heading)] hover:brightness-95"}`}
                >
                  {p.label}
                </button>
              ))}
            </div>
            {settings.extraTime > 0 && <p className="mt-2 text-xs text-[color:var(--m-muted)]">Your extra time setting (+{settings.extraTime}%) is applied on top.</p>}
          </fieldset>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button onClick={start} className="btn-chunk">
              Start
            </button>
            {best !== null && <span className="text-sm text-[color:var(--m-muted)]">Your best: {best} points</span>}
          </div>
        </>
      ) : phase === "play" ? (
        <>
          <div className="mt-3 flex items-center justify-between text-sm text-[color:var(--m-muted)]">
            <span>
              Score <strong className="tabular-nums text-[color:var(--m-heading)]">{score}</strong>
            </span>
            <span role="img" aria-label={`${lives} lives left`}>
              <span aria-hidden className="text-base tracking-widest text-[color:var(--m-bad)]">
                {"♥".repeat(Math.max(0, lives))}
                <span className="text-[color:var(--m-faint)]">{"♥".repeat(Math.max(0, LIVES - lives))}</span>
              </span>
            </span>
            <button onClick={() => setPaused((p) => !p)} className="min-h-11 px-2 font-semibold text-[color:var(--m-accent-text)] underline underline-offset-4 hover:no-underline">
              {paused ? "Resume" : "Pause"}
            </button>
          </div>
          <div className="relative mt-1 overflow-hidden border-x border-t border-[color:var(--m-border)] bg-[color:var(--m-surface)]" style={{ height: AREA }} aria-hidden>
            {!paused &&
              s.items.map((it) => {
                const p = Math.min(1, Math.max(0, (t - it.born) / it.life));
                const secs = Math.max(0, Math.ceil(it.life - (t - it.born)));
                return (
                  <div
                    key={it.id}
                    className={`absolute inset-x-2 overflow-hidden rounded-lg border-2 bg-[color:var(--m-canvas)] p-2.5 text-sm leading-snug text-[color:var(--m-text)] ${p > 0.75 ? "border-[color:var(--m-bad)]" : "border-[color:var(--m-field)]"}`}
                    style={{ height: CARD, top: p * (AREA - CARD - 4) + 2 }}
                  >
                    {it.term.definition}
                    {reduce && <span className="absolute bottom-1 right-2 text-xs font-semibold tabular-nums text-[color:var(--m-muted)]">{secs}s</span>}
                  </div>
                );
              })}
            {paused && <p className="p-6 text-center text-[15px] text-[color:var(--m-muted)]">Paused. The definitions are hidden until you resume.</p>}
          </div>
          <div className="h-1.5 bg-[color:var(--m-bad)]" aria-hidden />
          <form onSubmit={submit} className="mt-3 flex gap-2">
            <label className="sr-only" htmlFor="grav-in">
              Type the key term
            </label>
            <input
              id="grav-in"
              ref={input}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              disabled={paused}
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              placeholder="Type the key term"
              className="min-h-11 min-w-0 flex-1 rounded-lg border-2 border-[color:var(--m-field)] bg-[color:var(--m-surface)] px-3 text-base text-[color:var(--m-text)] outline-none focus:border-primary"
            />
            <button type="submit" disabled={paused} className="btn-chunk shrink-0 !px-4">
              Answer
            </button>
          </form>
          <p className="mt-1 text-xs text-[color:var(--m-muted)]">
            Terms cleared: {solved} of {DECK}. Spelling is forgiving: one slip in a long word still counts.
          </p>
          <p role="status" aria-live="polite" className="mt-2 min-h-[1.5rem] text-sm font-medium text-[color:var(--m-heading)]">
            {say}
          </p>
        </>
      ) : (
        <Result headline={phase === "won" ? `Cleared all ${DECK} terms with ${score} points` : `Game over: ${score} points`} detail={isBest ? "New best score!" : best !== null ? `Your best is ${best}.` : ""}>
          {missed.length > 0 && (
            <>
              <h2 className="mt-5 text-lg font-bold text-[color:var(--m-heading)]">Terms that landed</h2>
              <ul className="mt-1 divide-y divide-[color:var(--m-border)] border-y border-[color:var(--m-border)]">
                {missed.map((m, k) => (
                  <li key={k} className="py-3">
                    <p className="font-semibold text-[color:var(--m-heading)]">{m.term}</p>
                    <p className="text-[15px] text-[color:var(--m-text)]">{m.definition}</p>
                  </li>
                ))}
              </ul>
            </>
          )}
          <div className="mt-4 flex flex-wrap gap-3">
            <button onClick={start} className="btn-chunk">
              Play again
            </button>
            <button onClick={onClose} className={btn2}>
              {backLabel}
            </button>
          </div>
        </Result>
      )}
    </GameShell>
  );
}
