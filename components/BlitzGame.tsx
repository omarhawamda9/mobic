"use client";

/*
 * Mount: {show && <BlitzGame onAskAI={(p) => { setShow(false); send(p); }} onClose={() => setShow(false)} />}
 * Bank fields read: question|prompt|stem|text, options|choices|answers,
 * correctIndex|answerIndex|correctOption|correctAnswer|answer|correct (0-based, letter or exact text),
 * plus optional id, subject, topic, explanation|markScheme|rationale.
 */

import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type RefObject,
} from "react";
import katex from "katex";
import "katex/dist/katex.min.css";
import { SceneKey, Mode, PoolQuestion, SCENES, MODES, SPRINT_SECONDS, SUDDEN_SECONDS, MAX_LIVES, isRecord, questionsFor, bankCountFor, multiplierFor, speedBonus, type Attempt } from "@/lib/blitz";
import BlitzBoard, { clearLocalBoard, submitRun } from "./games/BlitzBoard";
import { PixelSubjectBackdrop } from "./games/PixelSubjectBackdrop";
import { gameStyle } from "./games/GameArt";
import { currentRoute, navigate } from "@/lib/routes";
import { readRound, saveRound } from "@/lib/roundStorage";
import { getSubject, subjectFromScene } from "@/lib/subjects";
import { recordEvidence } from "@/lib/evidence";
import type { Subject as CourseSubject } from "@/types/mobic";

export interface BlitzGameProps {
  /** The course picked on the Games page; the lobby starts on it (the student can still change it). */
  initialSubject?: CourseSubject;
  onAskAI?: (prompt: string) => void;
  onClose?: () => void;
}

/* ---------- Types and constants ---------- */

type Screen = "lobby" | "countdown" | "playing" | "results";
type PopupTone = "good" | "bad" | "bonus";

interface DealtCard {
  question: PoolQuestion;
  options: string[];
  correctIndex: number;
}

interface Reveal {
  chosen: number | null;
}

interface MissedItem {
  key: string;
  topic: string;
  prompt: string;
  options: string[];
  chosen: string | null;
  correct: string;
  explanation: string;
}

interface RunState {
  attempts: Attempt[];
  scene: SceneKey;
  mode: Mode;
  score: number;
  streak: number;
  maxStreak: number;
  lives: number;
  timeLeft: number;
  questionElapsed: number;
  lastFrame: number;
  lastTickSecond: number | null;
  shownTenths: number;
  attempted: number;
  solved: number;
  answerSeconds: number;
  answerCount: number;
  deck: PoolQuestion[];
  cursor: number;
  serial: number;
  card: DealtCard;
  reveal: Reveal | null;
  missed: MissedItem[];
  over: boolean;
}

interface ArenaView {
  scene: SceneKey;
  mode: Mode;
  score: number;
  streak: number;
  lives: number;
  timeLeft: number;
  serial: number;
  card: DealtCard;
  reveal: Reveal | null;
}

interface Popup {
  id: number;
  text: string;
  tone: PopupTone;
}

interface Summary {
  submission?: ReturnType<typeof submitRun>;
  scene: SceneKey;
  mode: Mode;
  score: number;
  accuracy: number;
  solved: number;
  attempted: number;
  maxStreak: number;
  averageSeconds: number | null;
  newBest: boolean;
  previousBest: number;
  missed: MissedItem[];
}

interface BestRecord {
  score: number;
  streak: number;
}

type Records = Record<SceneKey, Record<Mode, BestRecord>>;
type Palette = Record<string, string>;

const RECORDS_KEY = "mobic_blitz_records_v1";
const MUTED_KEY = "mobic_blitz_muted";
const REVEAL_MS = 360;
const COUNTDOWN_STEP_MS = 225;
const COUNTDOWN_LABELS: readonly string[] = ["3", "2", "1", "GO!"];
const OPTION_LETTERS: readonly string[] = ["A", "B", "C", "D"];

const MODE_META: Record<Mode, { label: string; rule: string }> = {
  sprint: {
    label: "60s Sprint",
    rule: "Start with 60s. +2s per hit, -3s per miss, streak multiplier.",
  },
  sudden: {
    label: "Sudden Death (3 Lives)",
    rule: "10s per question, 3 lives (♥♥♥). Miss or timeout loses a life.",
  },
};

const BUTTON_BASE = "cursor-pointer select-none border font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50";
const MENU_CARD = "relative w-full min-w-0 cursor-pointer rounded-xl border bg-[color:var(--m-surface)] transition-colors shadow-md";
const MENU_HEADING = "mb-2 w-fit rounded-md bg-[color:var(--m-canvas)] px-2 py-1 text-sm font-medium";
const PANEL = "rounded-xl border border-[color:var(--m-border)] bg-[color:var(--m-surface)]";
const SUMMARY_CARD = PANEL + " p-4";

const SELECTED_STYLE: CSSProperties = {
  boxShadow: "inset 0 0 0 1px var(--game-tone), 0 4px 14px #0002",
  borderColor: "var(--game-tone)",
  background: "color-mix(in srgb, var(--game-ink) 10%, var(--m-surface))",
};

/* ---------- Game helpers ---------- */

function shuffle<T>(items: readonly T[]): T[] {
  const copy = items.slice();
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function dealCard(question: PoolQuestion): DealtCard {
  const distractors = shuffle(
    question.options.map((_, index) => index).filter((index) => index !== question.correctIndex),
  ).slice(0, 3);
  const order = shuffle([question.correctIndex, ...distractors]);
  return {
    question,
    options: order.map((index) => question.options[index]),
    correctIndex: order.indexOf(question.correctIndex),
  };
}

function snapshot(run: RunState): ArenaView {
  return {
    scene: run.scene,
    mode: run.mode,
    score: run.score,
    streak: run.streak,
    lives: run.lives,
    timeLeft: run.timeLeft,
    serial: run.serial,
    card: run.card,
    reveal: run.reveal,
  };
}

function toMissed(run: RunState, chosen: number | null): MissedItem {
  const { card } = run;
  return {
    key: `${card.question.id}-${run.serial}`,
    topic: card.question.topic,
    prompt: card.question.prompt,
    options: card.options,
    chosen: chosen === null ? null : card.options[chosen],
    correct: card.options[card.correctIndex],
    explanation: card.question.explanation,
  };
}

function buildTutorPrompt(scene: SceneKey, item: MissedItem): string {
  return [
    `You are the Mobic AI Tutor. I missed this A-Level ${SCENE_META[scene].label} question in Blitz.`,
    `Topic: ${item.topic}`,
    `Question: ${item.prompt}`,
    `Options:\n${item.options.map((option, i) => `${OPTION_LETTERS[i]}. ${option}`).join("\n")}`,
    item.chosen === null ? "My answer: none, I ran out of time." : `My answer: ${item.chosen}`,
    `Correct answer: ${item.correct}`,
    item.explanation ? `Question bank note: ${item.explanation}` : "",
    "Explain the A-Level mark-scheme reasoning: why the correct answer earns the mark, why the other choice does not, " +
      "the key marking points, and the misconception to avoid.",
  ]
    .filter((line) => line !== "")
    .join("\n\n");
}

/* ---------- Persistence ---------- */

function emptyRecords(): Records {
  const blank = (): Record<Mode, BestRecord> => ({
    sprint: { score: 0, streak: 0 },
    sudden: { score: 0, streak: 0 },
  });
  return { biology: blank(), chemistry: blank(), mathematics: blank(), physics: blank(), furthermaths: blank(), computerscience: blank(), economics: blank() };
}

function readStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Storage can be blocked or full; the round still works from in-memory state.
  }
}

function safeCount(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0;
}

function parseRecords(raw: string | null): Records {
  const records = emptyRecords();
  if (!raw) return records;
  try {
    const data: unknown = JSON.parse(raw);
    if (!isRecord(data)) return records;
    for (const scene of SCENES) {
      const sceneData = data[scene];
      if (!isRecord(sceneData)) continue;
      for (const mode of MODES) {
        const entry = sceneData[mode];
        if (isRecord(entry)) {
          records[scene][mode] = { score: safeCount(entry.score), streak: safeCount(entry.streak) };
        }
      }
    }
  } catch {
    return emptyRecords();
  }
  return records;
}

/* ---------- Web Audio engine ---------- */

function useBlitzAudio() {
  const contextRef = useRef<AudioContext | null>(null);
  const mutedRef = useRef(false);
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    const stored = readStorage(MUTED_KEY) === "true";
    mutedRef.current = stored;
    setMuted(stored);
    return () => {
      const context = contextRef.current;
      contextRef.current = null;
      if (context && context.state !== "closed") void context.close();
    };
  }, []);

  const unlock = useCallback((): AudioContext | null => {
    if (typeof window === "undefined") return null;
    if (!contextRef.current) {
      const host = window as Window & typeof globalThis & { webkitAudioContext?: typeof AudioContext };
      const Constructor = host.AudioContext ?? host.webkitAudioContext;
      if (!Constructor) return null;
      contextRef.current = new Constructor();
    }
    const context = contextRef.current;
    if (context.state === "suspended") void context.resume().catch(() => {});
    return context;
  }, []);

  const tone = useCallback(
    (frequency: number, delay: number, duration: number, type: OscillatorType, volume: number) => {
      if (mutedRef.current) return;
      const context = unlock();
      if (!context) return;
      const start = context.currentTime + delay;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(frequency, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(volume, start + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.onended = () => {
        oscillator.disconnect();
        gain.disconnect();
      };
      oscillator.start(start);
      oscillator.stop(start + duration + 0.02);
    },
    [unlock],
  );

  const playCorrect = useCallback(
    (multiplier: number) => {
      const base = 523.25 * Math.pow(2, (multiplier - 1) / 12);
      tone(base, 0, 0.09, "square", 0.08);
      tone(base * 1.5, 0.08, 0.14, "triangle", 0.16);
    },
    [tone],
  );

  const playWrong = useCallback(() => {
    tone(110, 0, 0.12, "sawtooth", 0.16);
    tone(82.41, 0.15, 0.18, "sawtooth", 0.18);
  }, [tone]);

  const playTick = useCallback(() => tone(1568, 0, 0.035, "square", 0.05), [tone]);

  const playCountdown = useCallback(
    (final: boolean) => {
      if (final) {
        tone(880, 0, 0.12, "square", 0.1);
        tone(1318.5, 0.1, 0.25, "square", 0.1);
      } else {
        tone(660, 0, 0.12, "square", 0.1);
      }
    },
    [tone],
  );

  const playVictory = useCallback(() => {
    [523.25, 659.25, 783.99, 1046.5].forEach((frequency, index) => {
      tone(frequency, 0.2 + index * 0.11, index === 3 ? 0.35 : 0.1, "square", 0.09);
    });
  }, [tone]);

  const toggleMute = useCallback(() => {
    const next = !mutedRef.current;
    mutedRef.current = next;
    setMuted(next);
    writeStorage(MUTED_KEY, String(next));
    if (!next) tone(880, 0, 0.08, "square", 0.07);
  }, [tone]);

  return useMemo(
    () => ({ muted, unlock, toggleMute, playCorrect, playWrong, playTick, playCountdown, playVictory }),
    [muted, unlock, toggleMute, playCorrect, playWrong, playTick, playCountdown, playVictory],
  );
}

/* ---------- KaTeX rendering ---------- */

type MathSegment = { kind: "text"; value: string } | { kind: "math"; html: string; display: boolean };

function renderTex(tex: string, display: boolean): string {
  return katex.renderToString(tex, { displayMode: display, throwOnError: false, strict: "ignore" });
}

function parseMath(source: string): MathSegment[] {
  const pattern = /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|\\\$|\$((?:\\[\s\S]|[^$\\])+?)\$/g;
  const segments: MathSegment[] = [];
  let text = "";
  let last = 0;
  const flush = () => {
    if (text !== "") segments.push({ kind: "text", value: text });
    text = "";
  };
  let match: RegExpExecArray | null = pattern.exec(source);
  while (match !== null) {
    text += source.slice(last, match.index);
    last = pattern.lastIndex;
    if (match[0] === "\\$") {
      text += "$";
    } else {
      const display = match[1] !== undefined || match[2] !== undefined;
      const tex = match[1] ?? match[2] ?? match[3] ?? match[4] ?? "";
      flush();
      segments.push({ kind: "math", html: renderTex(tex, display), display });
    }
    match = pattern.exec(source);
  }
  text += source.slice(last);
  flush();
  return segments;
}

const MathText = memo(function MathText({ text }: { text: string }) {
  const segments = useMemo(() => parseMath(text), [text]);
  return (
    <>
      {segments.map((segment, index) =>
        segment.kind === "text" ? (
          <span key={index} className="whitespace-pre-wrap">
            {segment.value}
          </span>
        ) : (
          <span
            key={index}
            className={segment.display ? "block max-w-full overflow-x-auto overflow-y-hidden py-1" : "inline"}
            dangerouslySetInnerHTML={{ __html: segment.html }}
          />
        ),
      )}
    </>
  );
});

/* ---------- Pixel sprites ---------- */

const HEART_ROWS = [".XX.XX.", "XXXXXXX", "XXXXXXX", ".XXXXX.", "..XXX..", "...X..."];

const TROPHY_ROWS = [
  "..YYYYYYYY..",
  "YYYWYYYYYYYY",
  "Y.YWYYYYYY.Y",
  "Y.YWYYYYYY.Y",
  ".YYYYYYYYYY.",
  "...YYYYYY...",
  "....YYYY....",
  ".....YY.....",
  ".....YY.....",
  "...OOOOOO...",
  "..OOOOOOOO..",
];

const BOLT_ROWS = ["....YYY", "...YYY.", "..YYY..", ".YYYYYY", "...YYY.", "..YY...", ".YY....", "Y......"];

const SCENE_META: Record<
  SceneKey,
  { label: string; blurb: string; icon: string[]; palette: Palette }
> = {
  biology: {
    label: "Biology",
    blurb: "Cells, DNA and physiology",
    icon: [
      "GG............RR",
      "gGG..........RRr",
      ".gGG........RRr.",
      "..gGGWWWWWWRRr..",
      "...gGG....RRr...",
      "....gGG..RRr....",
      ".....gGGRRr.....",
      "......gGRr......",
      "......yYCc......",
      ".....yYYCCc.....",
      "....yYY..CCc....",
      "...yYY....CCc...",
      "..yYYWWWWWWCCc..",
      ".yYY........CCc.",
      "yYY..........CCc",
      "YY............CC",
    ],
    palette: {
      G: "#34d399",
      g: "#059669",
      R: "#fb7185",
      r: "#be123c",
      Y: "#fbbf24",
      y: "#b45309",
      C: "#22d3ee",
      c: "#0e7490",
      W: "#e0f2fe",
    },
  },
  chemistry: {
    label: "Chemistry",
    blurb: "Bonding, moles and mechanisms",
    icon: [
      "....WWWWWWWW....",
      ".....wWWWWw.....",
      "......W..W......",
      "......W..W......",
      "......W..W......",
      "......W..W......",
      ".....W....W.....",
      "....W......W....",
      "...W........W...",
      "..WLLLLLLLLLLW..",
      ".WGGGGGGGGGGGGW.",
      ".WGLGGGGGGGGGgW.",
      ".WGGGGGGGLGGGgW.",
      ".WGGGGGGGGGGggW.",
      ".WWWWWWWWWWWWWW.",
      ".wwwwwwwwwwwwww.",
    ],
    palette: { W: "#e2e8f0", w: "#94a3b8", G: "#10b981", g: "#047857", L: "#a7f3d0" },
  },
  mathematics: {
    label: "Mathematics",
    blurb: "Pure, calculus and series",
    icon: [
      "HHHHHHHHHHHHHHHH",
      "AAAAAAAAAAAAAAAA",
      "AAAa..........AA",
      ".AAAa.........AA",
      "..AAAa..........",
      "...AAAa.........",
      "....AAAa........",
      ".....AAAa.......",
      "......AAAa......",
      ".....AAAa.......",
      "....AAAa........",
      "...AAAa.........",
      "..AAAa..........",
      ".AAAa.........AA",
      "AAAAAAAAAAAAAAAA",
      "aaaaaaaaaaaaaaaa",
    ],
    palette: { H: "#fef3c7", A: "#fbbf24", a: "#b45309" },
  },
  physics: {
    label: "Physics",
    blurb: "Forces, fields and particles",
    icon: ["................",
      ".....o.OOo......",
      "....OOOOOOOOo...",
      "...OO......EEo..",
      "..OO.......EEO..",
      ".oO..........O..",
      "..O...NNNN...Oo.",
      ".OO...NNNN...OO.",
      ".OO...NNNN...OO.",
      ".oO...NNNN...O..",
      "..O..........Oo.",
      "..OO........OO..",
      "..oOO......OO...",
      "...oOOOOOOOO....",
      "......oOO.o.....",
      "................"],
    palette: { O: "#c084fc", o: "#7e22ce", N: "#fb7185", E: "#fde047" },
  },
  furthermaths: {
    label: "Further Maths",
    blurb: "Complex numbers, matrices and calculus",
    icon: ["...........EE...",
      "...........EEE..",
      "..........E...E.",
      "..........E.....",
      "..........E.....",
      ".........Ee.....",
      ".........Ee.....",
      ".........Ee.....",
      "........Ee......",
      "........Ee......",
      "........Ee......",
      ".......Ee.......",
      ".......Ee.......",
      ".EE...E.........",
      "..EEEE..........",
      "................"],
    palette: { E: "#93c5fd", e: "#2563eb" },
  },
  computerscience: {
    label: "Computer Science",
    blurb: "Systems, algorithms and data",
    icon: ["................",
      "................",
      "..........GG....",
      "..........GG....",
      ".....TTt.tGG....",
      "....TTt..GGTT...",
      "...TTt...GGtTT..",
      "..TTt...GG..tTT.",
      "...TTt..GG.tTT..",
      "....TTtGG.tTT...",
      ".....TTGGtTT....",
      "......GG........",
      "......GG........",
      "................",
      "................",
      "................"],
    palette: { T: "#5eead4", t: "#0f766e", G: "#fde68a" },
  },
  economics: {
    label: "Economics",
    blurb: "Markets, policy and trade",
    icon: ["................",
      "............YYY.",
      "...........YYYYY",
      "...........YYYYY",
      "...........YYYYY",
      ".........RRrYYY.",
      ".........RRr....",
      ".........RRr....",
      ".....RRr.RRr....",
      ".....RRr.RRr....",
      ".....RRr.RRr....",
      ".RRr.RRr.RRr....",
      ".RRr.RRr.RRr....",
      ".RRr.RRr.RRr....",
      ".RRr.RRr.RRr....",
      "rrrrrrrrrrrrrrrr"],
    palette: { R: "#fb7185", r: "#be123c", Y: "#fde047" },
  },
};

function PixelSprite({ rows, palette, className }: { rows: string[]; palette: Palette; className?: string }) {
  return (
    <svg
      viewBox={`0 0 ${rows[0].length} ${rows.length}`}
      className={className}
      shapeRendering="crispEdges"
      aria-hidden="true"
      focusable="false"
    >
      {rows.flatMap((row, y) =>
        Array.from(row).map((cell, x) =>
          palette[cell] ? <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill={palette[cell]} /> : null,
        ),
      )}
    </svg>
  );
}

/* ---------- UI pieces ---------- */

// Stops mouse clicks from leaving focus on a button, so Enter and Space keep driving the game.
function keepFocus(event: ReactMouseEvent): void {
  event.preventDefault();
}

function useAnimatedNumber(target: number): number {
  const [shown, setShown] = useState(target);
  const shownRef = useRef(target);
  useEffect(() => {
    if (document.documentElement.dataset.motion === "reduce") {
      shownRef.current = target;
      setShown(target);
      return;
    }
    const from = shownRef.current;
    const start = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const progress = Math.min(1, Math.max(0, (now - start) / 300));
      const value = Math.round(from + (target - from) * (1 - Math.pow(1 - progress, 3)));
      shownRef.current = value;
      setShown(value);
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target]);
  return shown;
}

function Lobby({
  selectedSubject,
  mode,
  records,
  setSelectedSubject,
  onMode,
}: {
  selectedSubject: SceneKey;
  mode: Mode;
  records: Records;
  setSelectedSubject: (subject: SceneKey) => void;
  onMode: (mode: Mode) => void;
}) {
  return (
    <div className="blitz-lobby mx-auto flex w-full max-w-3xl flex-col gap-4 py-4">
      <BlitzBoard scene={selectedSubject} mode={mode} label={SCENE_META[selectedSubject].label}>
        <section>
          <h2 className={MENU_HEADING}>
            1. Subject
          </h2>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 md:grid-cols-4">
            {SCENES.map((subj, index) => {
              const meta = SCENE_META[subj];
              const best = records[subj][mode];
              const active = subj === selectedSubject;
              const count = bankCountFor(subj);
              const total = count > 0 ? count : questionsFor(subj).length;
              return (
                <div key={subj} style={{ "--order": index } as CSSProperties} className="flex min-w-0">
                  <button
                    type="button"
                    aria-pressed={active}
                    onMouseDown={keepFocus}
                    onClick={() => setSelectedSubject(subj)}
                    style={active ? SELECTED_STYLE : undefined}
                    className={`${MENU_CARD} flex flex-col items-center gap-1 p-3.5 text-center max-[420px]:px-1 ${
                      active ? "" : "border-[color:var(--m-border)] hover:border-[color:var(--m-field)]"
                    }`}
                  >
                    <PixelSprite rows={meta.icon} palette={meta.palette} className="h-9 w-9" />
                    <span className="text-sm font-semibold sm:text-base">
                      {meta.label}
                    </span>
                    <span className="hidden font-sans text-xs font-medium text-[color:var(--m-muted)] sm:block">{meta.blurb}</span>
                    <span className="text-xs text-[color:var(--m-muted)]">
                      {total} {count > 0 ? "question" : "starter question"}
                      {total === 1 ? "" : "s"}
                    </span>
                    {(best.score > 0 || best.streak > 0) && (
                      <span className="pt-1 text-xs tabular-nums text-[color:var(--m-muted)]">
                        Best {best.score} · Streak {best.streak}
                      </span>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        <section>
          <h2 className={MENU_HEADING}>
            2. Mode · tap to start
          </h2>
          <div className="grid grid-cols-2 gap-3">
            {MODES.map((key) => {
              const active = key === mode;
              return (
                <div key={key} className="flex min-w-0">
                  <button
                    type="button"
                    aria-pressed={active}
                    onMouseDown={keepFocus}
                    onClick={() => onMode(key)}
                    style={active ? SELECTED_STYLE : undefined}
                    className={`${MENU_CARD} flex flex-col items-start justify-start gap-1 p-4 text-left ${
                      active ? "" : "border-[color:var(--m-border)] hover:border-[color:var(--m-field)]"
                    }`}
                  >
                    <span className="text-sm font-semibold sm:text-base">
                      {MODE_META[key].label}
                    </span>
                    <span className="font-sans text-[11px] font-medium text-[color:var(--m-muted)] sm:text-xs">
                      {MODE_META[key].rule}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      </BlitzBoard>
    </div>
  );
}

function Arena({
  view,
  popups,
  barRef,
  onAnswer,
}: {
  view: ArenaView;
  popups: Popup[];
  barRef: RefObject<HTMLDivElement | null>;
  onAnswer: (index: number) => void;
}) {
  const score = useAnimatedNumber(view.score);
  const multiplier = multiplierFor(view.streak);
  const maximum = view.mode === "sprint" ? SPRINT_SECONDS : SUDDEN_SECONDS;
  const urgent = view.timeLeft < 5;
  const amber = view.timeLeft < (view.mode === "sprint" ? 20 : 7);
  const barColor = urgent ? "bg-[color:var(--m-bad)]" : amber ? "bg-amber-400" : "bg-[color:var(--game-tone)]";
  const timeText = (Math.ceil(view.timeLeft * 10 - 0.000001) / 10).toFixed(1);
  const { card, reveal } = view;
  const multiplierStyle = [
    "border-[color:var(--m-border)] bg-[color:var(--m-box)] text-[color:var(--m-muted)]",
    "border-cyan-300 bg-cyan-950 text-cyan-200",
    "border-amber-300 bg-amber-950 text-amber-200",
    "border-rose-200 bg-rose-600 text-white",
  ][multiplier - 1];

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-3">
      <section className={`${PANEL} p-3 sm:p-4`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-2 text-sm font-medium">
            <span className="font-semibold text-[color:var(--m-heading)]">
              {SCENE_META[view.scene].label}
            </span>
            <span className="break-words px-1 py-1 text-[color:var(--m-muted)]">{card.question.topic}</span>
          </div>
          {view.mode === "sudden" && (
            <div className="flex gap-1" role="img" aria-label={`${view.lives} lives left`}>
              {Array.from({ length: MAX_LIVES }, (_, i) => (
                <PixelSprite
                  key={i}
                  rows={HEART_ROWS}
                  palette={{ X: i < view.lives ? "#fb7185" : "#334155" }}
                  className="h-6 w-7"
                />
              ))}
            </div>
          )}
        </div>
        <div className="mt-3 flex items-center gap-3">
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-[color:var(--m-track)]">
            <div
              ref={barRef}
              className={`h-full w-full origin-left transition-colors duration-300 ${barColor}`}
              style={{ transform: `scaleX(${view.timeLeft / maximum})` }}
            />
          </div>
          <span
            role="timer"
            className={`w-20 text-right text-2xl font-bold tabular-nums ${urgent ? "text-[color:var(--m-bad)]" : "text-[color:var(--m-heading)]"}`}
          >
            {timeText}s
          </span>
        </div>
        <div className="mt-3 flex items-center justify-between gap-3">
          <div className="text-xs uppercase text-[color:var(--m-muted)]">
            Score
            <strong className="block text-3xl tabular-nums text-[color:var(--m-heading)]">{score}</strong>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs uppercase text-[color:var(--m-muted)]">Streak {view.streak}</span>
            <span className={`rounded-lg border px-3 py-1 text-base font-semibold ${multiplierStyle}`}>
              {multiplier}x{multiplier === 4 ? " OVERDRIVE" : ""}
            </span>
          </div>
        </div>
      </section>

      <div className="relative">
        <section className={`${PANEL} relative p-5`}>
          <div
            className="pointer-events-none absolute inset-x-0 -top-4 z-20 flex flex-wrap justify-center gap-2"
            aria-live="polite"
          >
            {popups.map((popup) => (
              <span
                key={popup.id}
                className={`blitz-float rounded-lg border px-3 py-1 text-base font-bold ${
                  popup.tone === "good"
                    ? "border-emerald-200 bg-emerald-700 text-white"
                    : popup.tone === "bad"
                      ? "border-rose-200 bg-rose-700 text-white"
                      : "border-amber-100 bg-amber-400 text-slate-950"
                }`}
              >
                {popup.text}
              </span>
            ))}
          </div>
          <div
            className="min-h-[5rem] break-words text-lg font-medium leading-relaxed sm:text-xl"
          >
            <MathText key={view.serial} text={card.question.prompt} />
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {card.options.map((option, index) => {
              const isCorrect = reveal !== null && index === card.correctIndex;
              const isWrong = reveal !== null && reveal.chosen === index && index !== card.correctIndex;
              const style = isCorrect
                ? "border-[color:var(--m-good)] bg-[color:var(--m-good-bg)]"
                : isWrong
                  ? "border-[color:var(--m-bad)] bg-[color:var(--m-bad-bg)]"
                  : "border-[color:var(--m-border-strong)] bg-[color:var(--m-canvas)] hover:border-[color:var(--m-field)]";
              return (
                <button
                  key={`${view.serial}-${index}`}
                  type="button"
                  onMouseDown={keepFocus}
                  onClick={() => onAnswer(index)}
                  aria-disabled={reveal !== null}
                  data-result={isCorrect ? "good" : isWrong ? "bad" : undefined}
                  className={`flex min-h-[4rem] cursor-pointer select-none items-center gap-3 rounded-xl border p-3.5 text-left transition-transform duration-75 active:translate-y-[2px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-white ${style}`}
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[color:var(--m-track)] text-sm font-bold">
                    {isCorrect ? "✓" : isWrong ? "✕" : OPTION_LETTERS[index]}
                  </span>
                  <span className="min-w-0 flex-1 break-words font-sans text-base font-medium">
                    <MathText text={option} />
                  </span>
                  <kbd className="hidden text-xs text-[color:var(--m-muted)] sm:block">{index + 1}</kbd>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}

function Results({
  summary,
  onAskAI,
  onReplay,
  onMenu,
}: {
  summary: Summary;
  onAskAI?: (prompt: string) => void;
  onReplay: () => void;
  onMenu: () => void;
}) {
  const stats: Array<[string, string]> = [
    ["Accuracy", `${summary.accuracy}%`],
    ["Solved", `${summary.solved}/${summary.attempted}`],
    ["Max streak", String(summary.maxStreak)],
    ["Avg speed", summary.averageSeconds === null ? "—" : `${summary.averageSeconds.toFixed(2)}s`],
  ];
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-3">
      <section className={`game-result ${SUMMARY_CARD} flex flex-col items-center gap-3 text-center`}>
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-[color:var(--m-muted)]">
          {SCENE_META[summary.scene].label} · {MODE_META[summary.mode].label}
        </p>
        {summary.newBest && (
          <div className="blitz-pop flex items-center gap-3 border-2 border-amber-200 bg-amber-950 px-4 py-2">
            <PixelSprite
              rows={TROPHY_ROWS}
              palette={{ Y: "#fbbf24", W: "#fef3c7", O: "#b45309" }}
              className="h-12 w-12"
            />
            <strong className="text-lg uppercase text-amber-200">New Personal Best!</strong>
          </div>
        )}
        <div>
          <span className="text-xs uppercase text-[color:var(--m-muted)]">Final score</span>
          <strong className="block text-5xl tabular-nums text-[color:var(--m-heading)]">{summary.score}</strong>
          <span className="text-xs text-[color:var(--m-muted)]">Previous best: {summary.previousBest}</span>
        </div>
        <dl className="grid w-full grid-cols-2 gap-2 sm:grid-cols-4">
          {stats.map(([label, value]) => (
            <div key={label} className="rounded-lg border border-[color:var(--m-border)] bg-[color:var(--m-box)] p-3">
              <dt className="text-[11px] uppercase text-[color:var(--m-muted)]">{label}</dt>
              <dd className="text-xl font-semibold tabular-nums">
                {value}
              </dd>
            </div>
          ))}
        </dl>
        <div className="grid w-full gap-3 sm:grid-cols-2">
          <button
            type="button"
            onMouseDown={keepFocus}
            onClick={onReplay}
            className={`${BUTTON_BASE} rounded-lg border-transparent bg-primary py-3 text-base text-white hover:brightness-95`}
          >
            Play Again (Enter)
          </button>
          <button
            type="button"
            onMouseDown={keepFocus}
            onClick={onMenu}
            className={`${BUTTON_BASE} rounded-lg border-[color:var(--m-border)] bg-[color:var(--m-box)] py-3 text-base hover:bg-[color:var(--m-track)]`}
          >
            Change Subject / Mode
          </button>
        </div>
      </section>

      <BlitzBoard scene={summary.scene} mode={summary.mode} label={SCENE_META[summary.scene].label} result submission={summary.submission} />
      <div className={SUMMARY_CARD}>
        <h2 className="text-sm font-bold uppercase tracking-[0.2em] text-[color:var(--m-muted)]">
          Missed questions ({summary.missed.length})
        </h2>
        {summary.missed.length === 0 && (
          <p className="mt-2 font-sans text-[color:var(--m-muted)]">No missed questions this round.</p>
        )}
      </div>

      {summary.missed.length > 0 && (
        <ol className="flex flex-col gap-3">
          {summary.missed.map((item) => (
            <li key={item.key} className={SUMMARY_CARD}>
              <p className="text-[11px] font-bold uppercase text-[color:var(--m-muted)]">{item.topic}</p>
              <div
                className="mt-1 break-words text-base font-semibold leading-relaxed"
              >
                <MathText text={item.prompt} />
              </div>
              <div className="mt-3 grid gap-2 font-sans text-sm sm:grid-cols-2">
                <div className="min-w-0 break-words rounded-lg border border-rose-800 bg-rose-950 p-3 text-rose-100">
                  <span className="block text-xs font-bold uppercase text-rose-300">Your answer</span>
                  {item.chosen === null ? "Timed out" : <MathText text={item.chosen} />}
                </div>
                <div className="min-w-0 break-words rounded-lg border border-emerald-800 bg-emerald-950 p-3 text-emerald-100">
                  <span className="block text-xs font-bold uppercase text-emerald-300">Correct answer</span>
                  <MathText text={item.correct} />
                </div>
              </div>
              <button
                type="button"
                onClick={() => onAskAI?.(buildTutorPrompt(summary.scene, item))}
                disabled={!onAskAI}
                className="btn-chunk mt-3 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Ask AI Why
              </button>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

const GAME_CSS = `
@keyframes blitz-float {
  0% { opacity: 0; transform: translateY(8px); }
  15% { opacity: 1; transform: translateY(0); }
  70% { opacity: 1; }
  100% { opacity: 0; transform: translateY(-28px); }
}
@keyframes blitz-pop {
  0% { opacity: 0; transform: scale(0.6); }
  70% { opacity: 1; transform: scale(1.08); }
  100% { opacity: 1; transform: scale(1); }
}
.blitz-float { animation: blitz-float 800ms steps(16, end) forwards; }
.blitz-pop { animation: blitz-pop 220ms steps(6, end) both; }
[data-theme="contrast"] .blitz-art { display: none; }
.blitz-root .katex-display { margin: 0.35em 0; }
@media (prefers-reduced-motion: reduce) {
  .blitz-float, .blitz-pop { animation-timing-function: step-end; }
  .blitz-root .animate-pulse { animation: none; }
}
`;

/* ---------- Main component ---------- */

export default function BlitzGame({ onAskAI, onClose, initialSubject }: BlitzGameProps) {
  const audio = useBlitzAudio();
  const { unlock, playCorrect, playWrong, playTick, playCountdown, playVictory } = audio;

  const [entry] = useState(() => currentRoute());
  const roundId = useRef(new URLSearchParams(location.search).get("run") || "");
  const [screen, setScreen] = useState<Screen>(entry.mode === "sprint" || entry.mode === "sudden" ? "countdown" : "lobby");
  const [selectedSubject, setSelectedSubject] = useState<SceneKey>(() => (initialSubject ? (getSubject(initialSubject).game.scene as SceneKey) : "biology"));
  const [mode, setMode] = useState<Mode>(entry.mode === "sudden" ? "sudden" : "sprint");
  const [countStep, setCountStep] = useState(0);
  const [view, setView] = useState<ArenaView | null>(null);
  const [popups, setPopups] = useState<Popup[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [records, setRecords] = useState<Records>(emptyRecords);
  const [resetArmed, setResetArmed] = useState(false);

  const rootRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const runRef = useRef<RunState | null>(null);
  const recordsRef = useRef<Records>(emptyRecords());
  const lockTimerRef = useRef<number | null>(null);
  const popupTimersRef = useRef<Set<number>>(new Set<number>());
  const popupIdRef = useRef(0);

  const clearTimers = useCallback(() => {
    if (lockTimerRef.current !== null) window.clearTimeout(lockTimerRef.current);
    lockTimerRef.current = null;
    popupTimersRef.current.forEach((timer) => window.clearTimeout(timer));
    popupTimersRef.current.clear();
  }, []);

  useEffect(() => {
    const stored = parseRecords(readStorage(RECORDS_KEY));
    recordsRef.current = stored;
    setRecords(stored);
    return clearTimers;
  }, [clearTimers]);

  useEffect(() => {
    rootRef.current?.focus({ preventScroll: true });
    scrollRef.current?.scrollTo({ top: 0 });
    setResetArmed(false);
  }, [screen]);

  // The reset confirmation expires if it is not pressed a second time.
  useEffect(() => {
    if (!resetArmed) return;
    const timer = window.setTimeout(() => setResetArmed(false), 3000);
    return () => window.clearTimeout(timer);
  }, [resetArmed]);

  const resetHighScores = useCallback(() => {
    if (!resetArmed) {
      setResetArmed(true);
      return;
    }
    clearLocalBoard();
    const cleared = emptyRecords();
    recordsRef.current = cleared;
    setRecords(cleared);
    writeStorage(RECORDS_KEY, JSON.stringify(cleared));
    setResetArmed(false);
  }, [resetArmed]);

  const publish = useCallback(() => {
    const run = runRef.current;
    if (run) setView(snapshot(run));
  }, []);

  const pushPopups = useCallback((entries: Array<{ text: string; tone: PopupTone }>) => {
    const created = entries.map((entry) => {
      popupIdRef.current += 1;
      return { ...entry, id: popupIdRef.current };
    });
    setPopups(created);
    const timer = window.setTimeout(() => {
      popupTimersRef.current.delete(timer);
      setPopups((current) => current.filter((popup) => !created.some((item) => item.id === popup.id)));
    }, 800);
    popupTimersRef.current.add(timer);
  }, []);

  const finishRun = useCallback(() => {
    const run = runRef.current;
    if (!run || run.over) return;
    run.over = true;
    const previous = recordsRef.current[run.scene][run.mode];
    const newBest = run.score > previous.score;
    const updated: Records = {
      ...recordsRef.current,
      [run.scene]: {
        ...recordsRef.current[run.scene],
        [run.mode]: {
          score: Math.max(previous.score, run.score),
          streak: Math.max(previous.streak, run.maxStreak),
        },
      },
    };
    recordsRef.current = updated;
    setRecords(updated);
    writeStorage(RECORDS_KEY, JSON.stringify(updated));
    setSummary({
      submission: run.attempts.length > 0 ? submitRun(run.scene, run.mode, run.attempts, run.score, run.maxStreak) : undefined,
      scene: run.scene,
      mode: run.mode,
      score: run.score,
      accuracy: run.attempted === 0 ? 0 : Math.round((run.solved / run.attempted) * 100),
      solved: run.solved,
      attempted: run.attempted,
      maxStreak: run.maxStreak,
      averageSeconds: run.answerCount === 0 ? null : run.answerSeconds / run.answerCount,
      newBest,
      previousBest: previous.score,
      missed: run.missed.slice(),
    });
    setPopups([]);
    setScreen("results");
    if (newBest) playVictory();
  }, [playVictory]);

  const advanceDeck = useCallback(() => {
    const run = runRef.current;
    if (!run || run.over) return;
    if ((run.mode === "sprint" && run.timeLeft <= 0) || (run.mode === "sudden" && run.lives <= 0)) {
      finishRun();
      return;
    }
    run.cursor += 1;
    if (run.cursor >= run.deck.length) {
      const lastId = run.card.question.id;
      const next = shuffle(run.deck);
      if (next.length > 1 && next[0].id === lastId) [next[0], next[1]] = [next[1], next[0]];
      run.deck = next;
      run.cursor = 0;
    }
    run.card = dealCard(run.deck[run.cursor]);
    run.serial += 1;
    run.reveal = null;
    run.questionElapsed = 0;
    if (run.mode === "sudden") {
      run.timeLeft = SUDDEN_SECONDS;
      run.lastTickSecond = null;
    }
    run.shownTenths = Math.ceil(run.timeLeft * 10);
    run.lastFrame = performance.now();
    publish();
  }, [finishRun, publish]);

  const lockThenAdvance = useCallback(() => {
    if (lockTimerRef.current !== null) window.clearTimeout(lockTimerRef.current);
    lockTimerRef.current = window.setTimeout(() => {
      lockTimerRef.current = null;
      advanceDeck();
    }, REVEAL_MS);
  }, [advanceDeck]);

  const resolveAnswer = useCallback(
    (chosen: number | null) => {
      const run = runRef.current;
      if (!run || run.over || run.reveal) return;
      if (chosen !== null && chosen >= run.card.options.length) return;
      const correct = chosen === run.card.correctIndex;
      const course = subjectFromScene(run.scene);
      if (course) recordEvidence({ subject: course, topic: run.card.question.topic, text: `${run.card.question.prompt} ${run.card.options.join(" ")}`, src: "blitz", got: correct ? 1 : 0, max: 1 });
      run.attempts.push([run.card.question.id, chosen === null ? -1 : run.card.question.options.indexOf(run.card.options[chosen]), run.questionElapsed]);
      run.attempted += 1;
      if (chosen !== null) {
        run.answerSeconds += run.questionElapsed;
        run.answerCount += 1;
      }
      run.reveal = { chosen };

      if (correct) {
        const before = multiplierFor(run.streak);
        run.streak += 1;
        run.maxStreak = Math.max(run.maxStreak, run.streak);
        run.solved += 1;
        const multiplier = multiplierFor(run.streak);
        const bonus = run.mode === "sudden" ? speedBonus(run.questionElapsed) : 0;
        const gain = 100 * multiplier + bonus;
        run.score += gain;
        const entries: Array<{ text: string; tone: PopupTone }> = [];
        if (run.mode === "sprint") {
          const added = Math.min(2, SPRINT_SECONDS - run.timeLeft);
          run.timeLeft += added;
          entries.push({ text: added < 0.05 ? "TIME FULL" : `+${added.toFixed(1)}s`, tone: "good" });
        }
        entries.push({ text: `+${gain}`, tone: "good" });
        if (bonus > 0) entries.push({ text: `SPEED +${bonus}`, tone: "bonus" });
        if (multiplier > before) {
          entries.push({ text: multiplier === 4 ? "4x OVERDRIVE!" : `${multiplier}x STREAK!`, tone: "bonus" });
        }
        pushPopups(entries);
        playCorrect(multiplier);
      } else {
        run.streak = 0;
        run.missed.push(toMissed(run, chosen));
        if (run.mode === "sprint") {
          run.timeLeft = Math.max(0, run.timeLeft - 3);
          pushPopups([
            { text: "-3.0s", tone: "bad" },
            { text: "MISS!", tone: "bad" },
          ]);
        } else {
          run.lives -= 1;
          pushPopups([
            { text: "-1 LIFE", tone: "bad" },
            { text: chosen === null ? "TIME!" : "MISS!", tone: "bad" },
          ]);
        }
        playWrong();
      }
      if (run.timeLeft >= 5) run.lastTickSecond = null;
      run.shownTenths = Math.ceil(run.timeLeft * 10);
      publish();
      lockThenAdvance();
    },
    [lockThenAdvance, playCorrect, playWrong, publish, pushPopups],
  );

  const advanceClock = useCallback(
    (now: number) => {
      const run = runRef.current;
      if (!run || run.over) return;
      // Clamping the step means a hidden tab pauses the round instead of draining it.
      const delta = Math.min(0.25, Math.max(0, (now - run.lastFrame) / 1000));
      run.lastFrame = now;
      if (run.reveal) return;
      const used = Math.min(delta, run.timeLeft);
      run.timeLeft -= used;
      run.questionElapsed += used;

      if (run.timeLeft <= 0.0001) {
        run.timeLeft = 0;
        if (run.mode === "sudden") {
          resolveAnswer(null);
        } else {
          // The unanswered final card is listed for review but does not count against accuracy.
          run.reveal = { chosen: null };
          run.missed.push(toMissed(run, null));
          pushPopups([{ text: "TIME!", tone: "bad" }]);
          playWrong();
          publish();
          lockThenAdvance();
        }
        return;
      }

      if (run.timeLeft < 5) {
        const second = Math.ceil(run.timeLeft);
        if (second !== run.lastTickSecond) {
          run.lastTickSecond = second;
          playTick();
        }
      }
      const maximum = run.mode === "sprint" ? SPRINT_SECONDS : SUDDEN_SECONDS;
      if (barRef.current) barRef.current.style.transform = `scaleX(${run.timeLeft / maximum})`;
      const tenths = Math.ceil(run.timeLeft * 10);
      if (tenths !== run.shownTenths) {
        run.shownTenths = tenths;
        publish();
      }
    },
    [lockThenAdvance, playTick, playWrong, publish, pushPopups, resolveAnswer],
  );

  useEffect(() => {
    if (screen !== "playing") return;
    let frame = 0;
    const loop = () => {
      advanceClock(performance.now());
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [screen, advanceClock]);

  const answer = useCallback(
    (index: number) => {
      unlock();
      advanceClock(performance.now());
      resolveAnswer(index);
    },
    [advanceClock, resolveAnswer, unlock],
  );

  const beginRun = useCallback(() => {
    const deck = shuffle(questionsFor(selectedSubject));
    const duration = mode === "sprint" ? SPRINT_SECONDS : SUDDEN_SECONDS;
    runRef.current = {
      attempts: [],
      scene: selectedSubject,
      mode,
      score: 0,
      streak: 0,
      maxStreak: 0,
      lives: MAX_LIVES,
      timeLeft: duration,
      questionElapsed: 0,
      lastFrame: performance.now(),
      lastTickSecond: null,
      shownTenths: duration * 10,
      attempted: 0,
      solved: 0,
      answerSeconds: 0,
      answerCount: 0,
      deck,
      cursor: 0,
      serial: 1,
      card: dealCard(deck[0]),
      reveal: null,
      missed: [],
      over: false,
    };
    publish();
    setScreen("playing");
  }, [mode, publish, selectedSubject]);

  const startCountdown = useCallback((next: Mode = mode) => {
    roundId.current = crypto.randomUUID();
    navigate("/blitz/" + selectedSubject + "/" + next + "?run=" + roundId.current);
    unlock();
    clearTimers();
    runRef.current = null;
    setView(null);
    setSummary(null);
    setPopups([]);
    setCountStep(0);
    setScreen("countdown");
  }, [clearTimers, unlock, mode, selectedSubject]);

  // Pressing a game mode picks it and starts the countdown straight away.
  const pickMode = useCallback(
    (next: Mode) => {
      setMode(next);
      startCountdown(next);
    },
    [startCountdown],
  );

  useEffect(() => {
    if (screen !== "countdown") return;
    const timer = window.setTimeout(() => {
      if (countStep >= COUNTDOWN_LABELS.length - 1) beginRun();
      else setCountStep(countStep + 1);
    }, COUNTDOWN_STEP_MS);
    return () => window.clearTimeout(timer);
  }, [screen, countStep, beginRun]);

  // Countdown sound: a beep on 3, 2, 1 and a higher chime on GO.
  useEffect(() => {
    if (screen !== "countdown") return;
    playCountdown(countStep >= COUNTDOWN_LABELS.length - 1);
  }, [screen, countStep, playCountdown]);

  useEffect(() => {
    if (screen !== "countdown") return;
    if (!roundId.current) {
      roundId.current = crypto.randomUUID();
      navigate("/blitz/" + selectedSubject + "/" + mode + "?run=" + roundId.current, true);
      return;
    }
    const saved = readRound<{run: RunState; summary?: Summary}>("blitz." + roundId.current);
    if (!saved || saved.run.scene !== selectedSubject || saved.run.mode !== mode) return;
    if (saved.summary) {
      setSummary(saved.summary);
      setScreen("results");
      return;
    }
    runRef.current = { ...saved.run, lastFrame:performance.now() };
    publish();
    setScreen("playing");
    if (saved.run.reveal) lockThenAdvance();
    // Read only when entering a run from a URL.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (screen !== "playing" && screen !== "results") return;
    const key = "blitz." + roundId.current;
    const run = runRef.current;
    if (!run) return;
    const save = () => saveRound(key, {run, summary: summary ? {...summary, submission:undefined} : undefined});
    save();
    window.addEventListener("pagehide",save);
    return () => { save(); window.removeEventListener("pagehide",save); };
  }, [screen,summary]);
  const backToLobby = useCallback(() => {
    navigate("/blitz/" + selectedSubject);
    clearTimers();
    runRef.current = null;
    setView(null);
    setSummary(null);
    setPopups([]);
    setScreen("lobby");
  }, [clearTimers,selectedSubject]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;
      const target = event.target instanceof HTMLElement ? event.target : null;
      if (target && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))) return;

      if (event.key === "Escape") {
        event.preventDefault();
        if (screen === "lobby") onClose?.();
        else backToLobby();
        return;
      }
      if (screen === "playing") {
        const key = event.key.toLowerCase();
        const numberIndex = ["1", "2", "3", "4"].indexOf(key);
        const index = numberIndex >= 0 ? numberIndex : ["a", "b", "c", "d"].indexOf(key);
        if (index >= 0) {
          event.preventDefault();
          answer(index);
        }
        return;
      }
      // A button reached with Tab keeps its own Enter / Space behaviour.
      if (target?.closest("button,summary") && rootRef.current?.contains(target)) return;
      const starts = screen === "lobby" && (event.key === "Enter" || event.key === " ");
      const replays = screen === "results" && event.key === "Enter";
      if (starts || replays) {
        event.preventDefault();
        startCountdown();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [screen, answer, backToLobby, onClose, startCountdown]);

  const intensity = screen === "playing" && view ? multiplierFor(view.streak) : 1;
  const menuButton = `${BUTTON_BASE} min-h-11 min-w-11 rounded-lg px-3 py-2 text-xs sm:text-sm`;
  const neutralButton = `${menuButton} border-transparent hover:bg-[color:var(--m-track)]`;

  return (
    <div
      ref={rootRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label="Blitz revision game"
      onPointerDown={() => {
        unlock();
      }}
      style={gameStyle(subjectFromScene(selectedSubject) ?? initialSubject ?? "aqa-biology")}
      className="blitz-root game-stage fixed inset-0 z-[100] overflow-hidden bg-[color:var(--m-canvas)] pt-[var(--sat)] text-[color:var(--m-text)] outline-none"
    >
      <style>{GAME_CSS}</style>
      <PixelSubjectBackdrop
        subject={selectedSubject}
        intensity={intensity}
        isMenu={screen === "lobby"}
        className="fixed inset-0 z-0 h-full w-full pointer-events-none"
      />

      <div ref={scrollRef} className="relative z-10 flex h-full w-full flex-col justify-between overflow-y-auto px-4 py-3">
        <header
          className={`${PANEL} mx-auto flex w-full max-w-4xl shrink-0 flex-wrap items-center justify-between gap-2 px-3 py-2`}
        >
          <div className="flex items-center gap-2">
            <PixelSprite rows={BOLT_ROWS} palette={{ Y: "#fbbf24" }} className="h-7 w-6" />
            <h1 className="text-lg font-semibold">
              Blitz
            </h1>
          </div>
          <nav className="flex flex-wrap items-center gap-2" aria-label="Blitz menu">
            <button
              type="button"
              onMouseDown={keepFocus}
              onClick={audio.toggleMute}
              aria-pressed={!audio.muted}
              className={neutralButton}
            >
              {audio.muted ? "Sound OFF" : "Sound ON"}
            </button>
            {screen === "lobby" ? (
              <>
                <button
                  type="button"
                  onMouseDown={keepFocus}
                  onClick={resetHighScores}
                  className={
                    resetArmed ? `${menuButton} border-rose-200 bg-rose-700 text-white hover:bg-rose-600` : neutralButton
                  }
                >
                  {resetArmed ? "Confirm Reset?" : "Reset local bests"}
                </button>
                {onClose && (
                  <button
                    type="button"
                    onMouseDown={keepFocus}
                    onClick={onClose}
                    className={neutralButton}
                  >
                    ← Back to Mobic AI
                  </button>
                )}
              </>
            ) : (
              <>
                <button
                  type="button"
                  onMouseDown={keepFocus}
                  onClick={backToLobby}
                  className={neutralButton}
                >
                  Menu
                </button>
                {onClose && (
                  <button
                    type="button"
                    onMouseDown={keepFocus}
                    onClick={onClose}
                    aria-label="Close Blitz"
                    className={neutralButton}
                  >
                    ✕
                  </button>
                )}
              </>
            )}
          </nav>
        </header>

        <main className="my-auto w-full shrink-0 py-2">
          {screen === "lobby" && (
            <Lobby
              selectedSubject={selectedSubject}
              mode={mode}
              records={records}
              setSelectedSubject={scene => {setSelectedSubject(scene); navigate("/blitz/" + scene);}}
              onMode={pickMode}
            />
          )}
          {screen === "playing" && view && <Arena view={view} popups={popups} barRef={barRef} onAnswer={answer} />}
          {screen === "results" && summary && (
            <Results summary={summary} onAskAI={onAskAI} onReplay={() => startCountdown()} onMenu={backToLobby} />
          )}
        </main>

        <footer className="shrink-0 text-center text-[11px] text-[color:var(--m-muted)]">
          <span className="hidden rounded-md bg-[color:var(--m-canvas)] px-2 py-1 sm:inline-block">
            Enter/Space start · 1-4 or A-D answer · Esc back
          </span>
        </footer>
      </div>

      {screen === "countdown" && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center" aria-live="assertive">
          <div className={`${PANEL} flex h-48 w-72 flex-col items-center justify-center gap-2`}>
            <span key={countStep} className="blitz-pop text-7xl font-semibold text-[color:var(--m-heading)]">
              {COUNTDOWN_LABELS[countStep]}
            </span>
            <span className="text-center text-xs uppercase tracking-[0.2em] text-[color:var(--m-muted)]">
              {SCENE_META[selectedSubject].label} · {MODE_META[mode].label}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
