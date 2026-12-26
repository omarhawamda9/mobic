"use client";
import More from "@/components/site/More";

import { currentRoute, navigate, shareOrigin, updateQuery } from "@/lib/routes";
import { saveRound, readRound } from "@/lib/roundStorage";
import { replay } from "@/lib/friendChess";
import { useFriendGame } from "./games/useFriendGame";
import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent, ReactNode } from "react";
import { GameArt, gameStyle } from "./games/GameArt";
import { Chess } from "chess.js";
import type { Color, Move, PieceSymbol, Square } from "chess.js";
import katex from "katex";
import "katex/dist/katex.min.css";
import { BLITZ_BANK } from "@/data/blitzbank";
import { getSubject, subjectFromGameWord } from "@/lib/subjects";
import { recordEvidence } from "@/lib/evidence";
import type { Subject as CourseSubject } from "@/types/mobic";
import type { BlitzQuestion, BlitzSubject } from "@/data/blitzbank";

export interface ChessRevisionGameProps {
  /** The course picked on the Games page; both players start on it (changeable in the lobby). */
  initialSubject?: CourseSubject;
  onClose?: () => void;
  onAskAI?: (prompt: string) => void;
}

/* ================================================================== */
/*  Types and constants                                               */
/* ================================================================== */

type Screen = "lobby" | "arena" | "summary";
type Phase = "ready" | "promotion" | "question" | "resolving" | "waiting" | "over";
type GameMode = "bot" | "friend";
type PromotionPiece = "q" | "r" | "b" | "n";
type SoundName = "move" | "capture" | "check" | "correct" | "wrong" | "end";
type OutcomeKind = "checkmate" | "stalemate" | "draw" | "resign" | "lives";
type BoardThemeName = "green" | "slate";

interface ArenaQuestion {
  id: string;
  subject: BlitzSubject;
  topic: string;
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
}

interface Deck {
  subject: BlitzSubject;
  queue: ArenaQuestion[];
  lastId: string | null;
}

interface PendingMove {
  id: number;
  from: Square;
  to: Square;
  promotion?: PieceSymbol;
  san: string;
}

interface MissedRecord {
  key: string;
  player: Color;
  subject: BlitzSubject;
  topic: string;
  question: string;
  options: [string, string, string, string];
  pickedIndex: number;
  correctIndex: number;
  moveLabel: string;
}

interface Outcome {
  kind: OutcomeKind;
  winner: Color | null;
  title: string;
  detail: string;
}

interface PlayerStats {
  attempted: number;
  correct: number;
}

interface Challenge {
  fen: string;
  subjects: Record<Color, BlitzSubject>;
  lives: Record<Color, number>;
}

interface MatchSetup {
  mode?: GameMode;
  white?: string;
  black?: string;
  orient?: Color;
}

interface JoinInvite {
  host: string;
  hostColor: Color;
}

interface AiReply {
  status: "loading" | "done" | "error";
  text: string;
}

const MUTE_KEY = "mobic_chess_muted";
const NAME_KEY = "mobic_student_name";
const HASH_KEY = "mobic-chess";
const CHAT_ENDPOINT = "/api/chat";
const MAX_LIVES = 5;
const MIN_NAME_LENGTH = 2;
const MAX_NAME_LENGTH = 24;
const ELO_MIN = 400;
const ELO_MAX = 2200;
const ELO_STEP = 50;
const LETTERS = ["A", "B", "C", "D"] as const;
const FILES = ["a", "b", "c", "d", "e", "f", "g", "h"] as const;
const PROMOTION_CHOICES: readonly PromotionPiece[] = ["q", "r", "b", "n"];
const PIECE_NAMES: Record<PieceSymbol, string> = {
  p: "pawn",
  n: "knight",
  b: "bishop",
  r: "rook",
  q: "queen",
  k: "king",
};
const COLOR_NAMES: Record<Color, string> = { w: "White", b: "Black" };
const SUBJECTS: readonly BlitzSubject[] = ["Biology", "Chemistry", "Mathematics", "Physics", "Further Maths", "Computer Science", "Economics"];

const SUBJECT_THEME: Record<BlitzSubject, { accent: string; blurb: string }> = {
  Biology: { accent: "#7FB08F", blurb: "Cells, genetics, physiology and ecology" },
  Chemistry: { accent: "#E7AC58", blurb: "Physical, inorganic and organic chemistry" },
  Mathematics: { accent: "#62C7E1", blurb: "Pure, statistics and mechanics" },
  Physics: { accent: "#C48BDB", blurb: "Forces, waves, fields and nuclear physics" },
  "Further Maths": { accent: "#7FA0E8", blurb: "Complex numbers, matrices and differential equations" },
  "Computer Science": { accent: "#6FC7BD", blurb: "Systems, algorithms and data structures" },
  Economics: { accent: "#E58A9A", blurb: "Markets, macroeconomics and trade" },
};

const BOARD_THEMES: Record<BoardThemeName, { light: string; dark: string }> = {
  green: { light: "#E7E8D8", dark: "#678C78" },
  slate: { light: "#DFE8F2", dark: "#546F93" },
};

const C = {
  // All app colours come from the theme variables, so this screen follows light, dark, high contrast and warm.
  bg: "var(--m-canvas)",
  panel: "var(--m-surface)",
  matte: "var(--m-surface)",
  raised: "var(--m-box)",
  border: "var(--m-border)",
  borderStrong: "var(--m-border-strong)",
  text: "var(--m-text)",
  muted: "var(--m-muted)",
  faint: "var(--m-faint)",
  positive: "var(--m-good)",
  negative: "var(--m-bad)",
};

const HAIRLINE = `1px solid ${C.border}`;
const MONO = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";

/* ================================================================== */
/*  Question bank adapter                                             */
/* ================================================================== */

const FALLBACK_QUESTIONS: Record<BlitzSubject, ArenaQuestion[]> = {
  Biology: [
    {
      id: "fallback-bio-1",
      subject: "Biology",
      topic: "DNA replication",
      question: "Which enzyme joins adjacent DNA nucleotides during semi-conservative replication?",
      options: ["DNA polymerase", "DNA helicase", "RNA polymerase", "Restriction endonuclease"],
      correctIndex: 0,
    },
    {
      id: "fallback-bio-2",
      subject: "Biology",
      topic: "Photosynthesis",
      question: "Where does the light-independent reaction of photosynthesis take place?",
      options: ["Stroma", "Thylakoid membrane", "Mitochondrial matrix", "Cytoplasm"],
      correctIndex: 0,
    },
    {
      id: "fallback-bio-3",
      subject: "Biology",
      topic: "Biological molecules",
      question: "Which bond joins two amino acids in a polypeptide?",
      options: ["Peptide bond", "Glycosidic bond", "Ester bond", "Phosphodiester bond"],
      correctIndex: 0,
    },
    {
      id: "fallback-bio-4",
      subject: "Biology",
      topic: "Respiration",
      question: "What is the net yield of ATP from glycolysis per molecule of glucose?",
      options: ["2", "4", "32", "0"],
      correctIndex: 0,
    },
  ],
  Chemistry: [
    {
      id: "fallback-chem-1",
      subject: "Chemistry",
      topic: "Bonding",
      question: "What is the shape of a $\\text{CH}_4$ molecule?",
      options: ["Tetrahedral", "Trigonal planar", "Square planar", "Pyramidal"],
      correctIndex: 0,
    },
    {
      id: "fallback-chem-2",
      subject: "Chemistry",
      topic: "Amount of substance",
      question: "Which expression gives the amount of substance, $n$?",
      options: [
        "$n = \\dfrac{m}{M_r}$",
        "$n = mM_r$",
        "$n = \\dfrac{M_r}{m}$",
        "$n = m + M_r$",
      ],
      correctIndex: 0,
    },
    {
      id: "fallback-chem-3",
      subject: "Chemistry",
      topic: "Redox",
      question: "What is the oxidation state of sulfur in $\\text{SO}_4^{2-}$?",
      options: ["$+6$", "$+4$", "$-2$", "$+2$"],
      correctIndex: 0,
    },
    {
      id: "fallback-chem-4",
      subject: "Chemistry",
      topic: "Acids and bases",
      question: "What is the pH of $0.010\\ \\text{mol dm}^{-3}$ hydrochloric acid?",
      options: ["$2.00$", "$1.00$", "$12.00$", "$0.01$"],
      correctIndex: 0,
    },
  ],
  Mathematics: [
    {
      id: "fallback-maths-1",
      subject: "Mathematics",
      topic: "Differentiation",
      question: "Find $\\dfrac{d}{dx}\\left(x^3\\right)$.",
      options: ["$3x^2$", "$x^2$", "$3x^3$", "$\\dfrac{x^4}{4}$"],
      correctIndex: 0,
    },
    {
      id: "fallback-maths-2",
      subject: "Mathematics",
      topic: "Integration",
      question: "Find $\\displaystyle\\int \\frac{1}{x}\\,dx$ for $x \\neq 0$.",
      options: ["$\\ln|x| + C$", "$-\\dfrac{1}{x^2} + C$", "$x^{-2} + C$", "$e^x + C$"],
      correctIndex: 0,
    },
    {
      id: "fallback-maths-3",
      subject: "Mathematics",
      topic: "Trigonometry",
      question: "Simplify $\\sin^2\\theta + \\cos^2\\theta$.",
      options: ["$1$", "$0$", "$\\tan^2\\theta$", "$2$"],
      correctIndex: 0,
    },
    {
      id: "fallback-maths-4",
      subject: "Mathematics",
      topic: "Logarithms",
      question: "Evaluate $\\log_2 32$.",
      options: ["$5$", "$16$", "$4$", "$6$"],
      correctIndex: 0,
    },
  ],
  Physics: [
    {
      id: "fallback-phys-1",
      subject: "Physics",
      topic: "Measurements and errors",
      question: "Which of these is the SI base unit of electric current?",
      options: ["Ampere", "Coulomb", "Volt", "Ohm"],
      correctIndex: 0,
    },
    {
      id: "fallback-phys-2",
      subject: "Physics",
      topic: "Measurements and errors",
      question: "Which of these quantities is a vector?",
      options: ["Velocity", "Speed", "Mass", "Energy"],
      correctIndex: 0,
    },
    {
      id: "fallback-phys-3",
      subject: "Physics",
      topic: "Particles and radiation",
      question: "What is the quark composition of a neutron?",
      options: ["udd", "uud", "uus", "ddd"],
      correctIndex: 0,
    },
    {
      id: "fallback-phys-4",
      subject: "Physics",
      topic: "Particles and radiation",
      question: "Which particle is a lepton?",
      options: ["Electron", "Proton", "Pion", "Neutron"],
      correctIndex: 0,
    },
  ],
  "Further Maths": [
    {
      id: "fallback-fm-1",
      subject: "Further Maths",
      topic: "Complex numbers",
      question: "What is the value of i²?",
      options: ["-1", "1", "i", "0"],
      correctIndex: 0,
    },
    {
      id: "fallback-fm-2",
      subject: "Further Maths",
      topic: "Complex numbers",
      question: "What is |3 + 4i|?",
      options: ["5", "7", "25", "1"],
      correctIndex: 0,
    },
    {
      id: "fallback-fm-3",
      subject: "Further Maths",
      topic: "Complex numbers",
      question: "What is the complex conjugate of 2 - 3i?",
      options: ["2 + 3i", "-2 + 3i", "-2 - 3i", "3 - 2i"],
      correctIndex: 0,
    },
    {
      id: "fallback-fm-4",
      subject: "Further Maths",
      topic: "Complex numbers",
      question: "What is e^(iπ)?",
      options: ["-1", "1", "i", "0"],
      correctIndex: 0,
    },
  ],
  "Computer Science": [
    {
      id: "fallback-cs-1",
      subject: "Computer Science",
      topic: "Processors",
      question: "What does the program counter hold?",
      options: ["The address of the next instruction", "The current instruction", "The result of the ALU", "Data from memory"],
      correctIndex: 0,
    },
    {
      id: "fallback-cs-2",
      subject: "Computer Science",
      topic: "Processors",
      question: "What does the arithmetic logic unit (ALU) do?",
      options: ["Performs arithmetic and logic operations", "Fetches instructions", "Stores programs", "Controls input devices"],
      correctIndex: 0,
    },
    {
      id: "fallback-cs-3",
      subject: "Computer Science",
      topic: "Data",
      question: "How many bits are there in one byte?",
      options: ["8", "4", "16", "10"],
      correctIndex: 0,
    },
    {
      id: "fallback-cs-4",
      subject: "Computer Science",
      topic: "Data",
      question: "What is the binary number 1010 in denary?",
      options: ["10", "12", "5", "8"],
      correctIndex: 0,
    },
  ],
  Economics: [
    {
      id: "fallback-econ-1",
      subject: "Economics",
      topic: "Scarcity and choice",
      question: "What does scarcity mean in economics?",
      options: ["Limited resources compared with unlimited wants", "Too much supply", "High prices", "A budget surplus"],
      correctIndex: 0,
    },
    {
      id: "fallback-econ-2",
      subject: "Economics",
      topic: "Scarcity and choice",
      question: "What is opportunity cost?",
      options: ["The next best alternative forgone", "The money paid", "The total cost", "A sunk cost"],
      correctIndex: 0,
    },
    {
      id: "fallback-econ-3",
      subject: "Economics",
      topic: "Elasticities",
      question: "What is the sign of income elasticity of demand for a normal good?",
      options: ["Positive", "Negative", "Zero", "Infinite"],
      correctIndex: 0,
    },
    {
      id: "fallback-econ-4",
      subject: "Economics",
      topic: "Elasticities",
      question: "What is the sign of income elasticity of demand for an inferior good?",
      options: ["Negative", "Positive", "Zero", "Always greater than 1"],
      correctIndex: 0,
    },
  ],
};

function shuffle<T>(items: readonly T[]): T[] {
  const copy = items.slice();
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const temp = copy[i];
    copy[i] = copy[j];
    copy[j] = temp;
  }
  return copy;
}

function adaptQuestion(source: BlitzQuestion): ArenaQuestion | null {
  const options: readonly string[] = source.options ?? [];
  const correct = Number(source.correctIndex);
  if (options.length !== 4 || !Number.isInteger(correct) || correct < 0 || correct > 3) return null;
  return {
    id: String(source.id),
    subject: source.subject,
    topic: String(source.topic ?? "General"),
    question: String(source.question),
    options: [options[0], options[1], options[2], options[3]],
    correctIndex: correct,
  };
}

function getSubjectPool(subject: BlitzSubject): ArenaQuestion[] {
  const bank: readonly BlitzQuestion[] = Array.isArray(BLITZ_BANK) ? BLITZ_BANK : [];
  const real: ArenaQuestion[] = [];
  bank.forEach((entry) => {
    if (entry.subject !== subject) return;
    const adapted = adaptQuestion(entry);
    if (adapted) real.push(adapted);
  });
  if (real.length >= 4) return real;
  return real.concat(FALLBACK_QUESTIONS[subject].slice(0, 4 - real.length));
}

/** Draws without repeats until the deck is empty, then reshuffles. Mutates the deck. */
function drawFromDeck(deck: Deck): ArenaQuestion {
  if (deck.queue.length === 0) {
    const fresh = shuffle(getSubjectPool(deck.subject));
    const top = fresh.length - 1;
    if (fresh.length > 1 && fresh[top].id === deck.lastId) {
      const temp = fresh[0];
      fresh[0] = fresh[top];
      fresh[top] = temp;
    }
    deck.queue = fresh;
  }
  const base = deck.queue.pop() ?? FALLBACK_QUESTIONS[deck.subject][0];
  deck.lastId = base.id;
  const order = shuffle([0, 1, 2, 3]);
  return {
    ...base,
    options: [
      base.options[order[0]],
      base.options[order[1]],
      base.options[order[2]],
      base.options[order[3]],
    ],
    correctIndex: order.indexOf(base.correctIndex),
  };
}

function createDecks(): Record<BlitzSubject, Deck> {
  return {
    Biology: { subject: "Biology", queue: [], lastId: null },
    Chemistry: { subject: "Chemistry", queue: [], lastId: null },
    Mathematics: { subject: "Mathematics", queue: [], lastId: null },
    Physics: { subject: "Physics", queue: [], lastId: null },
    "Further Maths": { subject: "Further Maths", queue: [], lastId: null },
    "Computer Science": { subject: "Computer Science", queue: [], lastId: null },
    Economics: { subject: "Economics", queue: [], lastId: null },
  };
}

/* ================================================================== */
/*  KaTeX text renderer                                               */
/* ================================================================== */

const MATH_SPLIT = /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|(?<!\\)\$(?:\\.|[^$\\])+?\$)/g;

function MathText({ text }: { text: string }) {
  const parts = text.split(MATH_SPLIT);
  return (
    <span style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
      {parts.map((part, index) => {
        if (!part) return null;
        let tex: string | null = null;
        let display = false;
        if (part.length > 4 && part.startsWith("$$") && part.endsWith("$$")) {
          tex = part.slice(2, -2);
          display = true;
        } else if (part.startsWith("\\[") && part.endsWith("\\]")) {
          tex = part.slice(2, -2);
          display = true;
        } else if (part.startsWith("\\(") && part.endsWith("\\)")) {
          tex = part.slice(2, -2);
        } else if (part.length > 2 && part.startsWith("$") && part.endsWith("$")) {
          tex = part.slice(1, -1);
        }
        if (tex === null) return <span key={index}>{part.replace(/\\\$/g, "$")}</span>;
        const html = katex.renderToString(tex, {
          displayMode: display,
          throwOnError: false,
          strict: "ignore",
        });
        return (
          <span
            key={index}
            style={
              display
                ? { display: "block", overflowX: "auto", overflowY: "hidden", padding: "4px 0" }
                : undefined
            }
            dangerouslySetInnerHTML={{ __html: html }}
          />
        );
      })}
    </span>
  );
}

/* ================================================================== */
/*  /api/chat integration                                             */
/* ================================================================== */

/** Edit this if your route expects a different request body. */
function buildChatBody(prompt: string, subject?: string) {
  return { messages: [{ role: "user", content: prompt }], ...(subject ? { subject } : {}) };
}

function extractText(data: unknown): string | null {
  if (typeof data === "string") return data;
  if (!data || typeof data !== "object") return null;
  const record = data as Record<string, unknown>;
  for (const key of ["reply", "message", "content", "text", "answer", "response", "delta"]) {
    const found = extractText(record[key]);
    if (found !== null) return found;
  }
  if (Array.isArray(record.choices)) return extractText(record.choices[0]);
  return null;
}

function parseEventStream(raw: string): string {
  let output = "";
  raw.split(/\r?\n/).forEach((line) => {
    if (!line.startsWith("data:")) return;
    const payload = line.slice(5).replace(/^ /, "");
    if (!payload || payload === "[DONE]") return;
    try {
      output += extractText(JSON.parse(payload)) ?? "";
    } catch {
      output += payload;
    }
  });
  return output;
}

async function requestExplanation(
  prompt: string,
  signal: AbortSignal,
  onText: (text: string) => void,
  subject?: string,
): Promise<string> {
  const response = await fetch(CHAT_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(buildChatBody(prompt, subject)),
    signal,
  });
  if (!response.ok) throw new Error(`Request failed (${response.status})`);
  const type = response.headers.get("content-type") ?? "";

  if (type.includes("application/json")) {
    const text = extractText(await response.json());
    if (!text) throw new Error("Unrecognised response format");
    onText(text);
    return text;
  }

  let raw = "";
  const render = () => (type.includes("text/event-stream") ? parseEventStream(raw) : raw);
  if (response.body) {
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      raw += decoder.decode(value, { stream: true });
      onText(render());
    }
    raw += decoder.decode();
  } else {
    raw = await response.text();
  }
  const finalText = render();
  if (!finalText) throw new Error("Empty response");
  onText(finalText);
  return finalText;
}

/* ================================================================== */
/*  Difficulty model                                                  */
/* ================================================================== */

interface Difficulty {
  tier: string;
  depth: number;
  quiescence: boolean;
  blunderRate: number;
  noise: number;
  timeMs: number;
  color: string;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * Math.min(1, Math.max(0, t));
}

function getDifficulty(elo: number): Difficulty {
  if (elo <= 850) {
    return {
      tier: "Easy",
      depth: 1,
      quiescence: false,
      blunderRate: lerp(0.75, 0.35, (elo - 400) / 450),
      noise: 60,
      timeMs: 0,
      color: "var(--m-good)",
    };
  }
  if (elo <= 1350) {
    return {
      tier: "Medium",
      depth: 2,
      quiescence: false,
      blunderRate: lerp(0.28, 0.1, (elo - 900) / 450),
      noise: 45,
      timeMs: 0,
      color: "var(--m-warn)",
    };
  }
  if (elo <= 1850) {
    return {
      tier: "Hard",
      depth: 3,
      quiescence: true,
      blunderRate: lerp(0.08, 0.01, (elo - 1400) / 450),
      noise: lerp(20, 0, (elo - 1400) / 450),
      timeMs: 0,
      color: "var(--m-warn)",
    };
  }
  return {
    tier: "Extreme — 2000+",
    depth: elo >= 2100 ? 5 : 4,
    quiescence: true,
    blunderRate: 0,
    noise: 0,
    timeMs: lerp(1800, 3200, (elo - 1900) / 300),
    color: "var(--m-bad)",
  };
}

function eloLabel(elo: number): string {
  return elo >= ELO_MAX ? `${ELO_MAX}+` : String(elo);
}

/* ================================================================== */
/*  Fast search engine (root moves are always validated by chess.js)  */
/* ================================================================== */

type Side = 1 | -1;

const PAWN = 1;
const KNIGHT = 2;
const BISHOP = 3;
const ROOK = 4;
const QUEEN = 5;
const KING = 6;

const FLAG_NORMAL = 0;
const FLAG_EP = 1;
const FLAG_CASTLE_K = 2;
const FLAG_CASTLE_Q = 3;
const FLAG_DOUBLE = 4;

const INF = 1000000;
const MATE = 100000;

interface EngineMove {
  from: number;
  to: number;
  piece: number;
  captured: number;
  promo: number;
  flag: number;
  order: number;
}

interface EnginePosition {
  board: Int8Array;
  side: Side;
  castling: number;
  ep: number;
  kings: [number, number];
}

interface Undo {
  castling: number;
  ep: number;
}

interface SearchContext {
  deadline: number;
  canAbort: boolean;
  nodes: number;
  aborted: boolean;
}

const PIECE_CODE: Record<PieceSymbol, number> = { p: 1, n: 2, b: 3, r: 4, q: 5, k: 6 };
const MATERIAL = [0, 100, 320, 330, 500, 900, 0];

/* Piece-square tables, listed from a8 to h1 from the point of view of White. */
const PST_PAWN = [
  0, 0, 0, 0, 0, 0, 0, 0,
  50, 50, 50, 50, 50, 50, 50, 50,
  10, 10, 20, 30, 30, 20, 10, 10,
  5, 5, 10, 27, 27, 10, 5, 5,
  0, 0, 0, 25, 25, 0, 0, 0,
  5, -5, -10, 0, 0, -10, -5, 5,
  5, 10, 10, -22, -22, 10, 10, 5,
  0, 0, 0, 0, 0, 0, 0, 0,
];
const PST_KNIGHT = [
  -50, -40, -30, -30, -30, -30, -40, -50,
  -40, -20, 0, 0, 0, 0, -20, -40,
  -30, 0, 10, 15, 15, 10, 0, -30,
  -30, 5, 15, 22, 22, 15, 5, -30,
  -30, 0, 15, 22, 22, 15, 0, -30,
  -30, 5, 12, 15, 15, 12, 5, -30,
  -40, -20, 0, 5, 5, 0, -20, -40,
  -50, -40, -30, -30, -30, -30, -40, -50,
];
const PST_BISHOP = [
  -20, -10, -10, -10, -10, -10, -10, -20,
  -10, 0, 0, 0, 0, 0, 0, -10,
  -10, 0, 5, 10, 10, 5, 0, -10,
  -10, 5, 5, 12, 12, 5, 5, -10,
  -10, 0, 12, 12, 12, 12, 0, -10,
  -10, 10, 10, 10, 10, 10, 10, -10,
  -10, 8, 0, 0, 0, 0, 8, -10,
  -20, -10, -10, -10, -10, -10, -10, -20,
];
const PST_ROOK = [
  0, 0, 0, 0, 0, 0, 0, 0,
  5, 10, 10, 10, 10, 10, 10, 5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  0, 0, 0, 5, 5, 0, 0, 0,
];
const PST_QUEEN = [
  -20, -10, -10, -5, -5, -10, -10, -20,
  -10, 0, 0, 0, 0, 0, 0, -10,
  -10, 0, 5, 5, 5, 5, 0, -10,
  -5, 0, 5, 7, 7, 5, 0, -5,
  0, 0, 5, 7, 7, 5, 0, -5,
  -10, 5, 5, 5, 5, 5, 0, -10,
  -10, 0, 5, 0, 0, 0, 0, -10,
  -20, -10, -10, -5, -5, -10, -10, -20,
];
const PST_KING_MIDDLE = [
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -20, -30, -30, -40, -40, -30, -30, -20,
  -10, -20, -20, -20, -20, -20, -20, -10,
  20, 20, 0, 0, 0, 0, 20, 20,
  20, 30, 10, 0, 0, 10, 30, 20,
];
const PST_KING_END = [
  -50, -40, -30, -20, -20, -30, -40, -50,
  -30, -20, -10, 0, 0, -10, -20, -30,
  -30, -10, 20, 30, 30, 20, -10, -30,
  -30, -10, 30, 40, 40, 30, -10, -30,
  -30, -10, 30, 40, 40, 30, -10, -30,
  -30, -10, 20, 30, 30, 20, -10, -30,
  -30, -30, 0, 0, 0, 0, -30, -30,
  -50, -30, -30, -30, -30, -30, -30, -50,
];
const PST_BY_PIECE: number[][] = [[], PST_PAWN, PST_KNIGHT, PST_BISHOP, PST_ROOK, PST_QUEEN];

function buildLeaperTargets(offsets: ReadonlyArray<readonly [number, number]>): number[][] {
  return Array.from({ length: 64 }, (_, sq) => {
    const targets: number[] = [];
    offsets.forEach(([dr, dc]) => {
      const r = (sq >> 3) + dr;
      const c = (sq & 7) + dc;
      if (r >= 0 && r < 8 && c >= 0 && c < 8) targets.push(r * 8 + c);
    });
    return targets;
  });
}

const KNIGHT_TARGETS = buildLeaperTargets([
  [-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1],
]);
const KING_TARGETS = buildLeaperTargets([
  [-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1],
]);
/* Directions 0-3 are orthogonal and 4-7 are diagonal. */
const DIRECTIONS: ReadonlyArray<readonly [number, number]> = [
  [-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [-1, 1], [1, -1], [1, 1],
];
const RAYS: number[][][] = Array.from({ length: 64 }, (_, sq) =>
  DIRECTIONS.map(([dr, dc]) => {
    const ray: number[] = [];
    let r = (sq >> 3) + dr;
    let c = (sq & 7) + dc;
    while (r >= 0 && r < 8 && c >= 0 && c < 8) {
      ray.push(r * 8 + c);
      r += dr;
      c += dc;
    }
    return ray;
  }),
);

const CASTLE_MASK: number[] = Array.from({ length: 64 }, (_, sq) => {
  if (sq === 60) return 12;
  if (sq === 63) return 14;
  if (sq === 56) return 13;
  if (sq === 4) return 3;
  if (sq === 7) return 11;
  if (sq === 0) return 7;
  return 15;
});

function squareToIndex(square: string): number {
  return (8 - Number(square[1])) * 8 + (square.charCodeAt(0) - 97);
}

function parseFen(fen: string): EnginePosition {
  const [placement, turn, castle, ep] = fen.split(" ");
  const board = new Int8Array(64);
  const kings: [number, number] = [60, 4];
  let index = 0;
  for (let i = 0; i < placement.length; i += 1) {
    const ch = placement[i];
    if (ch === "/") continue;
    if (ch >= "1" && ch <= "8") {
      index += Number(ch);
      continue;
    }
    const type = "pnbrqk".indexOf(ch.toLowerCase()) + 1;
    const sign = ch === ch.toUpperCase() ? 1 : -1;
    board[index] = type * sign;
    if (type === KING) kings[sign === 1 ? 0 : 1] = index;
    index += 1;
  }
  let castling = 0;
  if (castle.includes("K")) castling |= 1;
  if (castle.includes("Q")) castling |= 2;
  if (castle.includes("k")) castling |= 4;
  if (castle.includes("q")) castling |= 8;
  return {
    board,
    side: turn === "w" ? 1 : -1,
    castling,
    ep: ep && ep !== "-" ? squareToIndex(ep) : -1,
    kings,
  };
}

function isAttacked(board: Int8Array, sq: number, by: Side): boolean {
  const row = sq >> 3;
  const col = sq & 7;
  const pawnRow = row + by;
  if (pawnRow >= 0 && pawnRow < 8) {
    if (col > 0 && board[pawnRow * 8 + col - 1] === by * PAWN) return true;
    if (col < 7 && board[pawnRow * 8 + col + 1] === by * PAWN) return true;
  }
  const knights = KNIGHT_TARGETS[sq];
  for (let i = 0; i < knights.length; i += 1) {
    if (board[knights[i]] === by * KNIGHT) return true;
  }
  const neighbours = KING_TARGETS[sq];
  for (let i = 0; i < neighbours.length; i += 1) {
    if (board[neighbours[i]] === by * KING) return true;
  }
  for (let d = 0; d < 8; d += 1) {
    const ray = RAYS[sq][d];
    for (let i = 0; i < ray.length; i += 1) {
      const piece = board[ray[i]];
      if (piece === 0) continue;
      if (piece * by > 0) {
        const type = Math.abs(piece);
        if (type === QUEEN || type === (d < 4 ? ROOK : BISHOP)) return true;
      }
      break;
    }
  }
  return false;
}

function inCheck(pos: EnginePosition): boolean {
  return isAttacked(pos.board, pos.kings[pos.side === 1 ? 0 : 1], pos.side === 1 ? -1 : 1);
}

function generatePseudoMoves(pos: EnginePosition, noisyOnly: boolean): EngineMove[] {
  const { board, side } = pos;
  const enemy: Side = side === 1 ? -1 : 1;
  const moves: EngineMove[] = [];
  const add = (from: number, to: number, captured: number, flag = FLAG_NORMAL, promo = 0) => {
    moves.push({ from, to, piece: board[from], captured, promo, flag, order: 0 });
  };

  for (let from = 0; from < 64; from += 1) {
    const piece = board[from];
    if (piece * side <= 0) continue;
    const type = Math.abs(piece);

    if (type === PAWN) {
      const forward = side === 1 ? -8 : 8;
      const startRow = side === 1 ? 6 : 1;
      const promoRow = side === 1 ? 0 : 7;
      const to = from + forward;
      if (to < 0 || to > 63) continue;
      const promotes = to >> 3 === promoRow;
      if (board[to] === 0) {
        if (promotes) {
          for (let p = QUEEN; p >= KNIGHT; p -= 1) add(from, to, 0, FLAG_NORMAL, p);
        } else if (!noisyOnly) {
          add(from, to, 0);
          if (from >> 3 === startRow && board[to + forward] === 0) {
            add(from, to + forward, 0, FLAG_DOUBLE);
          }
        }
      }
      for (let dc = -1; dc <= 1; dc += 2) {
        const col = (from & 7) + dc;
        if (col < 0 || col > 7) continue;
        const target = to + dc;
        if (board[target] * side < 0) {
          if (promotes) {
            for (let p = QUEEN; p >= KNIGHT; p -= 1) add(from, target, board[target], FLAG_NORMAL, p);
          } else {
            add(from, target, board[target]);
          }
        } else if (target === pos.ep && board[target] === 0) {
          add(from, target, enemy * PAWN, FLAG_EP);
        }
      }
    } else if (type === KNIGHT || type === KING) {
      const targets = type === KNIGHT ? KNIGHT_TARGETS[from] : KING_TARGETS[from];
      for (let i = 0; i < targets.length; i += 1) {
        const occupant = board[targets[i]];
        if (occupant * side > 0 || (noisyOnly && occupant === 0)) continue;
        add(from, targets[i], occupant);
      }
      const home = side === 1 ? 60 : 4;
      if (type === KING && !noisyOnly && from === home && !isAttacked(board, home, enemy)) {
        const kingRight = side === 1 ? 1 : 4;
        const queenRight = side === 1 ? 2 : 8;
        if (
          pos.castling & kingRight &&
          board[home + 1] === 0 &&
          board[home + 2] === 0 &&
          board[home + 3] === side * ROOK &&
          !isAttacked(board, home + 1, enemy)
        ) {
          add(from, home + 2, 0, FLAG_CASTLE_K);
        }
        if (
          pos.castling & queenRight &&
          board[home - 1] === 0 &&
          board[home - 2] === 0 &&
          board[home - 3] === 0 &&
          board[home - 4] === side * ROOK &&
          !isAttacked(board, home - 1, enemy)
        ) {
          add(from, home - 2, 0, FLAG_CASTLE_Q);
        }
      }
    } else {
      const first = type === BISHOP ? 4 : 0;
      const last = type === ROOK ? 4 : 8;
      for (let d = first; d < last; d += 1) {
        const ray = RAYS[from][d];
        for (let i = 0; i < ray.length; i += 1) {
          const occupant = board[ray[i]];
          if (occupant * side > 0) break;
          if (!noisyOnly || occupant !== 0) add(from, ray[i], occupant);
          if (occupant !== 0) break;
        }
      }
    }
  }
  return moves;
}

function makeMove(pos: EnginePosition, move: EngineMove): Undo {
  const undo: Undo = { castling: pos.castling, ep: pos.ep };
  const { board, side } = pos;
  board[move.to] = move.promo ? side * move.promo : move.piece;
  board[move.from] = 0;
  if (move.flag === FLAG_EP) {
    board[move.to + side * 8] = 0;
  } else if (move.flag === FLAG_CASTLE_K) {
    board[move.to - 1] = board[move.to + 1];
    board[move.to + 1] = 0;
  } else if (move.flag === FLAG_CASTLE_Q) {
    board[move.to + 1] = board[move.to - 2];
    board[move.to - 2] = 0;
  }
  if (Math.abs(move.piece) === KING) pos.kings[side === 1 ? 0 : 1] = move.to;
  pos.ep = move.flag === FLAG_DOUBLE ? (move.from + move.to) >> 1 : -1;
  pos.castling &= CASTLE_MASK[move.from] & CASTLE_MASK[move.to];
  pos.side = side === 1 ? -1 : 1;
  return undo;
}

function unmakeMove(pos: EnginePosition, move: EngineMove, undo: Undo): void {
  pos.side = pos.side === 1 ? -1 : 1;
  const { board, side } = pos;
  board[move.from] = move.piece;
  if (move.flag === FLAG_EP) {
    board[move.to] = 0;
    board[move.to + side * 8] = move.captured;
  } else {
    board[move.to] = move.captured;
  }
  if (move.flag === FLAG_CASTLE_K) {
    board[move.to + 1] = board[move.to - 1];
    board[move.to - 1] = 0;
  } else if (move.flag === FLAG_CASTLE_Q) {
    board[move.to - 2] = board[move.to + 1];
    board[move.to + 1] = 0;
  }
  if (Math.abs(move.piece) === KING) pos.kings[side === 1 ? 0 : 1] = move.from;
  pos.castling = undo.castling;
  pos.ep = undo.ep;
}

/** Legal moves, ordered with captures (MVV-LVA), promotions and checks first. */
function legalOrderedMoves(pos: EnginePosition, noisyOnly: boolean): EngineMove[] {
  const pseudo = generatePseudoMoves(pos, noisyOnly);
  const legal: EngineMove[] = [];
  const mover = pos.side;
  const enemy: Side = mover === 1 ? -1 : 1;
  for (let i = 0; i < pseudo.length; i += 1) {
    const move = pseudo[i];
    const undo = makeMove(pos, move);
    if (!isAttacked(pos.board, pos.kings[mover === 1 ? 0 : 1], enemy)) {
      let order = 0;
      if (move.captured) {
        order += 10000 + MATERIAL[Math.abs(move.captured)] * 10 - MATERIAL[Math.abs(move.piece)] / 10;
      }
      if (move.promo) order += 9000 + MATERIAL[move.promo];
      if (inCheck(pos)) order += 5000;
      move.order = order;
      legal.push(move);
    }
    unmakeMove(pos, move, undo);
  }
  return legal.sort((a, b) => b.order - a.order);
}

/** Static evaluation from the point of view of the side to move. */
function evaluate(pos: EnginePosition): number {
  let score = 0;
  let heavyMaterial = 0;
  for (let sq = 0; sq < 64; sq += 1) {
    const piece = pos.board[sq];
    if (piece === 0) continue;
    const type = Math.abs(piece);
    if (type === KING) continue;
    if (type !== PAWN) heavyMaterial += MATERIAL[type];
    const tableIndex = piece > 0 ? sq : sq ^ 56;
    score += (piece > 0 ? 1 : -1) * (MATERIAL[type] + PST_BY_PIECE[type][tableIndex]);
  }
  const kingTable = heavyMaterial <= 2600 ? PST_KING_END : PST_KING_MIDDLE;
  score += kingTable[pos.kings[0]] - kingTable[pos.kings[1] ^ 56];
  return score * pos.side;
}

/** Resolves captures and check evasions so stronger levels do not stop mid-exchange. */
function quiescence(pos: EnginePosition, alpha: number, beta: number, ply: number, depth: number): number {
  const checked = inCheck(pos);
  let lower = alpha;
  let moves: EngineMove[];
  if (checked) {
    moves = legalOrderedMoves(pos, false);
    if (moves.length === 0) return -MATE + ply;
    if (depth <= 0) return evaluate(pos);
  } else {
    const standPat = evaluate(pos);
    if (standPat >= beta) return beta;
    if (standPat > lower) lower = standPat;
    if (depth <= 0) return lower;
    moves = legalOrderedMoves(pos, true);
  }
  for (let i = 0; i < moves.length; i += 1) {
    const undo = makeMove(pos, moves[i]);
    const score = -quiescence(pos, -beta, -lower, ply + 1, depth - 1);
    unmakeMove(pos, moves[i], undo);
    if (score >= beta) return beta;
    if (score > lower) lower = score;
  }
  return lower;
}

function alphaBeta(
  pos: EnginePosition,
  depth: number,
  alpha: number,
  beta: number,
  ply: number,
  useQuiescence: boolean,
  context: SearchContext,
): number {
  context.nodes += 1;
  if (context.canAbort && (context.nodes & 1023) === 0 && Date.now() > context.deadline) {
    context.aborted = true;
  }
  if (context.aborted) return 0;
  if (depth === 0) {
    if (useQuiescence) return quiescence(pos, alpha, beta, ply, 4);
    if (inCheck(pos) && legalOrderedMoves(pos, false).length === 0) return -MATE + ply;
    return evaluate(pos);
  }
  const moves = legalOrderedMoves(pos, false);
  if (moves.length === 0) return inCheck(pos) ? -MATE + ply : 0;
  let lower = alpha;
  for (let i = 0; i < moves.length; i += 1) {
    const undo = makeMove(pos, moves[i]);
    const score = -alphaBeta(pos, depth - 1, -beta, -lower, ply + 1, useQuiescence, context);
    unmakeMove(pos, moves[i], undo);
    if (score >= beta) return beta;
    if (score > lower) lower = score;
  }
  return lower;
}

function randomItem<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

interface RootCandidate {
  engine: EngineMove;
  match: Move;
  drawn: boolean;
  score: number;
}

function chooseBotMove(game: Chess, elo: number): Move | null {
  const legal = game.moves({ verbose: true });
  if (legal.length === 0) return null;
  const difficulty = getDifficulty(elo);
  if (Math.random() < difficulty.blunderRate) return randomItem(legal);

  const position = parseFen(game.fen());
  const ordered = shuffle(legalOrderedMoves(position, false)).sort((a, b) => b.order - a.order);
  const candidates: RootCandidate[] = [];

  for (let i = 0; i < ordered.length; i += 1) {
    const engine = ordered[i];
    const match = legal.find(
      (m) =>
        squareToIndex(m.from) === engine.from &&
        squareToIndex(m.to) === engine.to &&
        (m.promotion ? PIECE_CODE[m.promotion] : 0) === engine.promo,
    );
    if (!match) continue;
    game.move({ from: match.from, to: match.to, promotion: match.promotion });
    const mates = game.isCheckmate();
    const drawn = !mates && (game.isStalemate() || game.isThreefoldRepetition() || game.isDraw());
    game.undo();
    if (mates) return match;
    candidates.push({ engine, match, drawn, score: 0 });
  }

  const deadline = Date.now() + difficulty.timeMs;
  const firstDepth = difficulty.depth >= 4 ? 2 : difficulty.depth;
  let best: Move | null = null;

  for (let depth = firstDepth; depth <= difficulty.depth; depth += 1) {
    const context: SearchContext = { deadline, canAbort: depth > 4, nodes: 0, aborted: false };
    let iterationBest: Move | null = null;
    let iterationScore = -INF;

    for (let i = 0; i < candidates.length; i += 1) {
      const candidate = candidates[i];
      let score = 0;
      if (!candidate.drawn) {
        const undo = makeMove(position, candidate.engine);
        const window = difficulty.noise > 0 ? INF : -iterationScore;
        score = -alphaBeta(position, depth - 1, -INF, window, 1, difficulty.quiescence, context);
        unmakeMove(position, candidate.engine, undo);
      }
      if (context.aborted) break;
      if (difficulty.noise > 0) score += (Math.random() - 0.5) * difficulty.noise * 2;
      candidate.score = score;
      if (score > iterationScore) {
        iterationScore = score;
        iterationBest = candidate.match;
      }
    }

    if (context.aborted) break;
    best = iterationBest;
    /* Search the previous best line first on the next iteration. */
    candidates.sort((a, b) => b.score - a.score);
    if (best) {
      const bestIndex = candidates.findIndex((candidate) => candidate.match === best);
      if (bestIndex > 0) candidates.unshift(candidates.splice(bestIndex, 1)[0]);
    }
  }
  return best ?? legal[0];
}

function winnerTitle(winner: Color, mode: GameMode): string {
  if (mode === "friend") return `${COLOR_NAMES[winner]} wins`;
  return winner === "w" ? "You win" : "Mobic Bot wins";
}

function detectGameOver(game: Chess, mode: GameMode): Outcome | null {
  if (game.isCheckmate()) {
    const winner: Color = game.turn() === "b" ? "w" : "b";
    return { kind: "checkmate", winner, title: winnerTitle(winner, mode), detail: "Checkmate." };
  }
  if (game.isStalemate()) {
    return { kind: "stalemate", winner: null, title: "Draw", detail: "Stalemate: no legal moves and no check." };
  }
  if (game.isInsufficientMaterial()) {
    return { kind: "draw", winner: null, title: "Draw", detail: "Insufficient material to checkmate." };
  }
  if (game.isThreefoldRepetition()) {
    return { kind: "draw", winner: null, title: "Draw", detail: "Threefold repetition." };
  }
  if (game.isDraw()) {
    return { kind: "draw", winner: null, title: "Draw", detail: "Fifty-move rule." };
  }
  return null;
}

/* ================================================================== */
/*  Material and captured pieces                                      */
/* ================================================================== */

const PIECE_VALUES: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const START_COUNTS: Record<PieceSymbol, number> = { p: 8, n: 2, b: 2, r: 2, q: 1, k: 1 };
const CAPTURABLE: readonly PieceSymbol[] = ["p", "n", "b", "r", "q"];

/** White material minus Black material. */
function materialBalance(position: Chess): number {
  let balance = 0;
  position.board().forEach((row) => {
    row.forEach((piece) => {
      if (piece) balance += (piece.color === "w" ? 1 : -1) * PIECE_VALUES[piece.type];
    });
  });
  return balance;
}

function missingPieces(game: Chess, color: Color): PieceSymbol[] {
  const counts: Record<PieceSymbol, number> = { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 };
  game.board().forEach((row) => {
    row.forEach((piece) => {
      if (piece && piece.color === color) counts[piece.type] += 1;
    });
  });
  const missing: PieceSymbol[] = [];
  CAPTURABLE.forEach((type) => {
    for (let i = counts[type]; i < START_COUNTS[type]; i += 1) missing.push(type);
  });
  return missing;
}

/** Pieces captured BY each colour: the starting deficit plus every capture since. */
function capturedPieces(game: Chess, baseline: Record<Color, PieceSymbol[]>): Record<Color, PieceSymbol[]> {
  const result: Record<Color, PieceSymbol[]> = { w: baseline.w.slice(), b: baseline.b.slice() };
  game.history({ verbose: true }).forEach((move) => {
    if (move.captured) result[move.color].push(move.captured);
  });
  result.w.sort((a, b) => PIECE_VALUES[a] - PIECE_VALUES[b]);
  result.b.sort((a, b) => PIECE_VALUES[a] - PIECE_VALUES[b]);
  return result;
}

/* ================================================================== */
/*  Challenge links                                                   */
/* ================================================================== */

/** Friend challenge link: opens the app on the chess board with the host name, subject and position. */
function buildFriendLink(playerName: string, subject: BlitzSubject, fen: string): string {
  const params = new URLSearchParams({ mode: "friend", host: playerName, sub: subject, fen });
  return `${shareOrigin()}/chess?${params}`;
}

/** Legacy hash links (#mobic-chess?...) are still understood. */
function readChallenge(hash: string): Challenge | null {
  const prefix = `#${HASH_KEY}?`;
  if (!hash.startsWith(prefix)) return null;
  const params = new URLSearchParams(hash.slice(prefix.length));
  const fen = params.get("fen");
  if (!fen) return null;
  try {
    new Chess(fen);
  } catch {
    return null;
  }
  const subjectFrom = (value: string | null): BlitzSubject =>
    SUBJECTS.find((item) => item === value) ?? "Biology";
  const livesFrom = (value: string | null): number => {
    const parsed = Number(value);
    return Number.isInteger(parsed) && parsed >= 1 && parsed <= MAX_LIVES ? parsed : MAX_LIVES;
  };
  return {
    fen,
    subjects: { w: subjectFrom(params.get("ws")), b: subjectFrom(params.get("bs")) },
    lives: { w: livesFrom(params.get("wl")), b: livesFrom(params.get("bl")) },
  };
}

function readStoredName(): string {
  try {
    return (window.localStorage.getItem(NAME_KEY) ?? "").trim().slice(0, MAX_NAME_LENGTH);
  } catch {
    return "";
  }
}

/* ================================================================== */
/*  Web Audio                                                         */
/* ================================================================== */

function playTone(ctx: AudioContext, frequency: number, offset: number, duration: number, volume: number): void {
  const start = ctx.currentTime + offset;
  const oscillator = ctx.createOscillator();
  const gain = ctx.createGain();
  oscillator.type = "sine";
  oscillator.frequency.setValueAtTime(frequency, start);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.connect(gain);
  gain.connect(ctx.destination);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.02);
}

function playNoise(ctx: AudioContext, duration: number, volume: number, cutoff: number): void {
  const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) {
    data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 3);
  }
  const source = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  source.buffer = buffer;
  filter.type = "lowpass";
  filter.frequency.value = cutoff;
  gain.gain.value = volume;
  source.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  source.start();
}

function synthesise(ctx: AudioContext, name: SoundName): void {
  switch (name) {
    case "move":
      playNoise(ctx, 0.05, 0.4, 1600);
      break;
    case "capture":
      playNoise(ctx, 0.09, 0.65, 2400);
      break;
    case "check":
      playNoise(ctx, 0.05, 0.4, 1800);
      playTone(ctx, 620, 0.03, 0.12, 0.08);
      break;
    case "correct":
      playTone(ctx, 660, 0, 0.12, 0.07);
      break;
    case "wrong":
      playTone(ctx, 200, 0, 0.18, 0.1);
      break;
    case "end":
      playTone(ctx, 440, 0, 0.22, 0.08);
      playTone(ctx, 330, 0.18, 0.3, 0.08);
      break;
  }
}

function readMuted(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(MUTE_KEY) === "true";
  } catch {
    return false;
  }
}

/* ================================================================== */
/*  SVG Staunton pieces                                               */
/* ================================================================== */

function pieceBody(type: PieceSymbol, detail: string): ReactNode {
  switch (type) {
    case "p":
      return (
        <>
          <path d="M18.4 20.5 C18.2 25.5 15.5 28.5 13.5 32 H31.5 C29.5 28.5 26.8 25.5 26.6 20.5 Z" />
          <rect x="15.5" y="18.2" width="14" height="3.4" rx="1" />
          <circle cx="22.5" cy="13" r="6" />
        </>
      );
    case "r":
      return (
        <>
          <path d="M15.5 17.5 H29.5 L31 32 H14 Z" />
          <path d="M11.5 7.5 H16.5 V11 H20 V7.5 H25 V11 H28.5 V7.5 H33.5 V15 L30 18.5 H15 L11.5 15 Z" />
          <path d="M15.5 22 H29.5" fill="none" stroke={detail} />
        </>
      );
    case "n":
      return (
        <>
          <path d="M14 32 C14 26 18.5 24.5 21 20.5 C18.5 21.5 16 23.8 13.8 23.6 C12.5 24 11.6 25.6 10 24.4 C8.3 23 8.8 20.8 10.2 18.8 C12.2 15.8 13.8 14.2 15.2 11.8 C16.4 9.8 18 9 19.4 8.7 L20 4.8 L23.4 8.4 C29.8 9.4 33.8 15 33.8 21.8 C33.8 26 31.6 28.6 31.8 32 Z" />
          <circle cx="17.6" cy="13.8" r="1.25" fill={detail} stroke="none" />
          <path d="M23.8 11.2 C28.4 13.4 30.6 19 29 26" fill="none" stroke={detail} />
          <path d="M10.8 21.4 L12 20.6" fill="none" stroke={detail} />
        </>
      );
    case "b":
      return (
        <>
          <path d="M18 29 H27 L30.5 32 H14.5 Z" />
          <path d="M22.5 9 C17 12.5 14.2 17.5 15.3 21.8 C15.9 24.3 17.8 25.6 18.3 27 H26.7 C27.2 25.6 29.1 24.3 29.7 21.8 C30.8 17.5 28 12.5 22.5 9 Z" />
          <rect x="15.5" y="26.2" width="14" height="3.4" rx="1" />
          <circle cx="22.5" cy="6.6" r="2.6" />
          <path d="M25.8 14.2 L20.4 20.8" fill="none" stroke={detail} />
        </>
      );
    case "q":
      return (
        <>
          <path d="M10.5 13.5 L15.6 23.5 L16.6 11 L20.6 22.5 L22.5 9.5 L24.4 22.5 L28.4 11 L29.4 23.5 L34.5 13.5 L31.5 28.5 H13.5 Z" />
          <circle cx="10.2" cy="12" r="2.3" />
          <circle cx="16.4" cy="9.4" r="2.3" />
          <circle cx="22.5" cy="7.6" r="2.3" />
          <circle cx="28.6" cy="9.4" r="2.3" />
          <circle cx="34.8" cy="12" r="2.3" />
          <rect x="12.8" y="27.4" width="19.4" height="4.6" rx="1" />
          <path d="M15.5 25.4 Q22.5 23.4 29.5 25.4" fill="none" stroke={detail} />
        </>
      );
    case "k":
      return (
        <>
          <path d="M22.5 13.5 C27.2 13.5 28.4 17.2 26.8 20 C30 15.4 36.4 16.8 35.8 22 C35.4 25.4 31.8 27 30.8 29 H14.2 C13.2 27 9.6 25.4 9.2 22 C8.6 16.8 15 15.4 18.2 20 C16.6 17.2 17.8 13.5 22.5 13.5 Z" />
          <path d="M21 3.5 H24 V6.8 H27.3 V9.8 H24 V14 H21 V9.8 H17.7 V6.8 H21 Z" />
          <rect x="13" y="28" width="19" height="4" rx="1" />
          <path d="M22.5 20.5 V27.5" fill="none" stroke={detail} />
        </>
      );
  }
}

function ChessPiece({ type, color, silhouette = false }: { type: PieceSymbol; color: Color; silhouette?: boolean }) {
  const white = color === "w";
  const flat = white ? "#CBD5E1" : "#8B9BB4";
  const fill = silhouette ? flat : white ? "#FAF9F4" : "#273248";
  const stroke = silhouette ? flat : white ? "#283146" : "#101A2D";
  const detail = silhouette ? "#1B2335" : white ? "#283146" : "#DDE6F3";
  return (
    <svg
      viewBox="0 0 45 45"
      width="100%"
      height="100%"
      aria-hidden="true"
      style={{ display: "block", position: "relative", zIndex: 2, pointerEvents: "none" }}
    >
      <g fill={fill} stroke={stroke} strokeWidth="1.2" strokeLinejoin="round" strokeLinecap="round">
        {pieceBody(type, detail)}
        <rect x="12" y="31.6" width="21" height="4" rx="1" />
        <rect x="9.2" y="35.2" width="26.6" height="5" rx="1.2" />
      </g>
    </svg>
  );
}

/* ================================================================== */
/*  Board with drag-and-drop and click-to-move                        */
/* ================================================================== */

/** Include the rook when castling. The board is always rendered from the
 * committed position, so animation never changes move legality or hit tests. */
function moveOrigin(move: Move | null, square: Square) {
  if (!move) return null;
  if (move.to === square) return move.from;
  if (square[1] !== move.to[1]) return null;
  if (move.flags.includes("k") && square[0] === "f") return "h" + square[1];
  if (move.flags.includes("q") && square[0] === "d") return "a" + square[1];
  return null;
}

interface BoardProps {
  position: Chess;
  orientation: Color;
  theme: BoardThemeName;
  selected: Square | null;
  targets: Move[];
  lastMove: Move | null;
  pending: PendingMove | null;
  interactive: boolean;
  onSelect: (square: Square | null) => void;
  onMove: (from: Square, to: Square) => void;
}

interface DragState {
  pointerId: number;
  from: Square;
  startX: number;
  startY: number;
  x: number;
  y: number;
  size: number;
  over: Square | null;
  active: boolean;
  wasSelected: boolean;
}

function Board({
  position,
  orientation,
  theme,
  selected,
  targets,
  lastMove,
  pending,
  interactive,
  onSelect,
  onMove,
}: BoardProps) {
  const boardRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const tapRef = useRef<{ id: number; square: Square } | null>(null);
  const [drag, setDragState] = useState<DragState | null>(null);
  const colors = BOARD_THEMES[theme];
  const turn = position.turn();
  const checkedColor = position.inCheck() ? turn : null;

  const setDrag = (next: DragState | null) => {
    dragRef.current = next;
    setDragState(next);
  };

  useEffect(() => {
    dragRef.current = null;
    setDragState(null);
  }, [position, interactive, orientation]);

  const squareAt = (clientX: number, clientY: number): Square | null => {
    const rect = boardRef.current?.getBoundingClientRect();
    if (!rect) return null;
    const col = Math.floor(((clientX - rect.left) / rect.width) * 8);
    const row = Math.floor(((clientY - rect.top) / rect.height) * 8);
    if (col < 0 || col > 7 || row < 0 || row > 7) return null;
    const file = FILES[orientation === "w" ? col : 7 - col];
    const rank = orientation === "w" ? 8 - row : row + 1;
    return `${file}${rank}` as Square;
  };

  const isTarget = (square: Square) => targets.some((move) => move.to === square);

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!interactive || !event.isPrimary || event.button !== 0) return;
    const square = squareAt(event.clientX, event.clientY);
    const rect = boardRef.current?.getBoundingClientRect();
    if (!square || !rect) return;
    const piece = position.get(square);
    if (piece && piece.color === turn) {
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      setDrag({
        pointerId: event.pointerId,
        from: square,
        startX: event.clientX,
        startY: event.clientY,
        x: event.clientX - rect.left,
        y: event.clientY - rect.top,
        size: rect.width / 8,
        over: square,
        active: false,
        wasSelected: selected === square,
      });
      onSelect(square);
    } else if (selected && isTarget(square)) {
      // Remember the tap; the move is made when the pointer lifts (see onPointerUp), so the answer panel
      // cannot appear under a finger that is still down.
      tapRef.current = { id: event.pointerId, square };
    } else {
      onSelect(null);
    }
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const current = dragRef.current;
    const rect = boardRef.current?.getBoundingClientRect();
    if (!current || !rect || current.pointerId !== event.pointerId) return;
    const distance = Math.hypot(event.clientX - current.startX, event.clientY - current.startY);
    if (!current.active && distance < 5) return;
    setDrag({
      ...current,
      active: true,
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
      over: squareAt(event.clientX, event.clientY),
    });
  };

  const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    const tap = tapRef.current;
    if (tap && tap.id === event.pointerId) {
      tapRef.current = null;
      const upSquare = squareAt(event.clientX, event.clientY);
      if (upSquare === tap.square && selected && isTarget(upSquare)) onMove(selected, upSquare);
      return;
    }
    const current = dragRef.current;
    if (!current || current.pointerId !== event.pointerId) return;
    setDrag(null);
    if (current.active) {
      const square = squareAt(event.clientX, event.clientY);
      if (square && square !== current.from) onMove(current.from, square);
    } else if (current.wasSelected) {
      onSelect(null);
    }
  };

  /** Keyboard activation only: pointer input is handled above. */
  const activateByKeyboard = (square: Square) => {
    if (!interactive) return;
    if (selected && isTarget(square)) {
      onMove(selected, square);
      return;
    }
    const piece = position.get(square);
    onSelect(piece && piece.color === turn && square !== selected ? square : null);
  };

  const rows = position.board();
  const indices = orientation === "w" ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];
  const dragged = drag?.active ? position.get(drag.from) : null;

  return (
    <div style={{ position: "relative", width: "100%" }}>
      <div
        ref={boardRef}
        role="group"
        aria-label="Chess board"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          tapRef.current = null;
          setDrag(null);
        }}
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(8, minmax(0, 1fr))",
          gridTemplateRows: "repeat(8, minmax(0, 1fr))",
          width: "100%",
          aspectRatio: "1 / 1",
          borderRadius: 10,
          boxShadow: "0 6px 24px rgb(0 0 0 / 14%), 0 0 0 1px var(--m-border)",
          overflow: "hidden",
          userSelect: "none",
          WebkitUserSelect: "none",
          touchAction: interactive ? "none" : "auto",
        }}
      >
        {indices.map((r, displayRow) =>
          indices.map((c, displayCol) => {
            const piece = rows[r][c];
            const square = `${FILES[c]}${8 - r}` as Square;
            const light = (r + c) % 2 === 0;
            const labelColor = light ? colors.dark : colors.light;
            const target = targets.find((move) => move.to === square);
            const origin = moveOrigin(lastMove, square);
            const direction = orientation === "w" ? 1 : -1;
            const captureSquare = lastMove?.flags.includes("e") ? lastMove.to[0] + lastMove.from[1] : lastMove?.to;
            const highlighted =
              selected === square || lastMove?.from === square || lastMove?.to === square;
            const isPending = pending?.from === square || pending?.to === square;
            const kingInCheck = piece !== null && piece.type === "k" && piece.color === checkedColor;
            const hovering = drag?.active && drag.over === square;
            const beingDragged = drag?.active && drag.from === square;
            return (
              <button
                key={square}
                type="button"
                aria-disabled={!interactive}
                onClick={(event) => {
                  if (event.detail === 0) activateByKeyboard(square);
                }}
                aria-label={
                  piece
                    ? `${square}, ${COLOR_NAMES[piece.color]} ${PIECE_NAMES[piece.type]}`
                    : `${square}, empty`
                }
                style={{
                  position: "relative",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  minWidth: 0,
                  minHeight: 0,
                  padding: 0,
                  margin: 0,
                  border: "none",
                  borderRadius: 0,
                  background: light ? colors.light : colors.dark,
                  zIndex: origin ? 4 : undefined,
                  cursor: interactive && (target || piece?.color === turn) ? "grab" : "default",
                }}
              >
                {highlighted && <span style={{ ...overlayStyle, background: "rgba(108, 218, 243, 0.48)" }} />}
                {kingInCheck && (
                  <span
                    style={{
                      ...overlayStyle,
                      background: "rgba(200,50,50,0.55)",
                    }}
                  />
                )}
                {(isPending || hovering) && (
                  <span
                    style={{
                      ...overlayStyle,
                      zIndex: 3,
                      boxShadow: `inset 0 0 0 3px ${hovering ? "rgba(255,255,255,0.75)" : "#334155"}`,
                    }}
                  />
                )}
                {displayCol === 0 && (
                  <span className="mc-coord" aria-hidden="true" data-c={8 - r} style={{ ...coordStyle, top: 3, left: 3, color: labelColor }} />
                )}
                {displayRow === 7 && (
                  <span className="mc-coord" aria-hidden="true" data-c={FILES[c]} style={{ ...coordStyle, bottom: 2, right: 3, color: labelColor }} />
                )}
                {lastMove?.captured && square === captureSquare && (
                  <span className="mc-capture" aria-hidden>
                    <ChessPiece type={lastMove.captured} color={lastMove.color === "w" ? "b" : "w"} />
                  </span>
                )}
                {piece && (
                  <span
                    className={origin ? "mc-piece mc-slide" : "mc-piece"}
                    style={{
                      ...(origin && {
                        "--move-x": `${(origin.charCodeAt(0) - square.charCodeAt(0)) * 100 * direction}%`,
                        "--move-y": `${(Number(square[1]) - Number(origin[1])) * 100 * direction}%`,
                      }),
                      opacity: beingDragged ? 0.3 : 1,
                      pointerEvents: "none",
                    }}
                  >
                    <ChessPiece type={piece.type} color={piece.color} />
                  </span>
                )}
                {target && !target.captured && (
                  <span
                    style={{
                      position: "absolute",
                      width: "28%",
                      height: "28%",
                      borderRadius: "50%",
                      background: "rgba(15,23,42,0.24)",
                      zIndex: 3,
                      pointerEvents: "none",
                    }}
                  />
                )}
                {target && target.captured && (
                  <span
                    style={{
                      ...overlayStyle,
                      zIndex: 3,
                      borderRadius: "50%",
                      boxShadow: "inset 0 0 0 4px rgba(15,23,42,0.28)",
                    }}
                  />
                )}
              </button>
            );
          }),
        )}
      </div>
      {drag && dragged && (
        <div
          aria-hidden="true"
          style={{
            position: "absolute",
            left: drag.x - drag.size / 2,
            top: drag.y - drag.size / 2,
            width: drag.size,
            height: drag.size,
            zIndex: 8,
            pointerEvents: "none",
          }}
        >
          <ChessPiece type={dragged.type} color={dragged.color} />
        </div>
      )}
    </div>
  );
}

const overlayStyle: CSSProperties = { position: "absolute", inset: 0, pointerEvents: "none", zIndex: 1 };

const coordStyle: CSSProperties = {
  position: "absolute",
  fontSize: "clamp(8px, 1.3vw, 11px)",
  fontWeight: 700,
  lineHeight: 1,
  zIndex: 2,
  pointerEvents: "none",
};

/* ================================================================== */
/*  Shared styles                                                     */
/* ================================================================== */

const cardStyle: CSSProperties = {
  background: C.matte,
  border: HAIRLINE,
  borderRadius: 10,
  padding: 16,
};

const tagStyle: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
  padding: "4px 9px",
  borderRadius: 6,
  border: HAIRLINE,
  background: C.panel,
  fontSize: 12,
  fontWeight: 600,
  color: C.muted,
};

const buttonStyle: CSSProperties = {
  padding: "8px 13px",
  borderRadius: 8,
  border: HAIRLINE,
  background: C.matte,
  color: C.text,
  fontSize: 13,
  fontWeight: 600,
  cursor: "pointer",
};

const primaryButtonStyle: CSSProperties = {
  padding: "12px 24px",
  borderRadius: 14,
  border: "1px solid rgb(var(--m-primary-rgb))",
  background: "rgb(var(--m-primary-rgb))",
  color: "#FFFFFF",
  boxShadow: "0 4px 0 0 rgb(0 0 0 / 0.35)",
  fontSize: 15,
  fontWeight: 700,
  cursor: "pointer",
};

const sectionTitleStyle: CSSProperties = {
  margin: "0 0 10px",
  fontSize: 11,
  fontWeight: 700,
  letterSpacing: "0.08em",
  textTransform: "uppercase",
  color: C.faint,
};

const choiceGridStyle: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
  gap: 10,
};

const copiedPillStyle: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
  padding: "5px 11px",
  borderRadius: 999,
  border: `1px solid ${C.positive}`,
  background: "var(--m-good-bg)",
  color: C.positive,
  fontSize: 12,
  fontWeight: 700,
  whiteSpace: "nowrap",
};

const GLOBAL_CSS = `
.mc-root *, .mc-root *::before, .mc-root *::after { box-sizing: border-box; }
.mc-root button, .mc-root input { font-family: inherit; -webkit-tap-highlight-color: transparent; }
.mc-root button:focus-visible, .mc-root input:focus-visible { outline: 2px solid #94A3B8; outline-offset: 2px; }
.mc-btn { transition: background-color 0.12s ease, border-color 0.12s ease, filter 0.12s ease; }
.mc-piece, .mc-capture { width: 100%; height: 100%; padding: 4%; filter: drop-shadow(0 2px 1px rgb(0 0 0 / .18)); }
.mc-slide { animation: mcMove .2s cubic-bezier(.2,.65,.3,1); }
.mc-capture { position: absolute; inset: 0; pointer-events: none; opacity: 0; animation: mcCapture .2s ease-out; }
@keyframes mcMove { from { transform: translate(var(--move-x),var(--move-y)); } }
@keyframes mcCapture { from { opacity: 1; } to { opacity: 0; transform: scale(.72); } }
.mc-root [aria-label="Chess board"] button:focus-visible { outline-offset: -3px !important; outline-color: #101522 !important; box-shadow: inset 0 0 0 4px #fff; }
.mc-coord::after { content: attr(data-c); }
.mc-btn:hover:not(:disabled) { filter: brightness(1.08); border-color: var(--m-border-strong) !important; }
.mc-btn:disabled { cursor: default; opacity: 0.45; }
.mc-answer:disabled { opacity: 1; }
.mc-arena { display: flex; flex-wrap: wrap; justify-content: center; align-items: flex-start; gap: 18px; }
.mc-board-column { width: min(92vw, 440px); max-width: 100%; flex: 0 0 auto; }
@media (min-width: 900px) { .mc-board-column { width: min(max(300px, calc(100dvh / var(--zoom, 1) - 14rem)), 640px, 54%); } }
.mc-range { -webkit-appearance: none; appearance: none; width: 100%; height: 24px; background: transparent; cursor: pointer; margin: 0; }
.mc-range::-webkit-slider-runnable-track { height: 4px; border-radius: 2px; background: var(--m-track); }
.mc-range::-moz-range-track { height: 4px; border-radius: 2px; background: var(--m-track); }
.mc-range::-webkit-slider-thumb { -webkit-appearance: none; width: 18px; height: 18px; margin-top: -7px; border-radius: 50%; border: 3px solid #1B2335; background: #F8FAFC; box-shadow: 0 0 0 1px rgba(255,255,255,0.3); }
.mc-range::-moz-range-thumb { width: 12px; height: 12px; border-radius: 50%; border: 3px solid #1B2335; background: #F8FAFC; box-shadow: 0 0 0 1px rgba(255,255,255,0.3); }
@keyframes mcFade { from { opacity: 0; } to { opacity: 1; } }
@media (prefers-reduced-motion: reduce) { .mc-root * { animation: none !important; transition: none !important; } }
`;

/* ================================================================== */
/*  Interface components                                              */
/* ================================================================== */

function ModeSwitch({ mode, onChange }: { mode: GameMode; onChange: (mode: GameMode) => void }) {
  const options: ReadonlyArray<{ value: GameMode; label: string }> = [
    { value: "bot", label: "vs Mobic Bot" },
    { value: "friend", label: "Play with a Friend" },
  ];
  return (
    <div
      role="group"
      aria-label="Game mode"
      style={{ display: "inline-flex", padding: 3, gap: 3, background: C.panel, border: HAIRLINE, borderRadius: 9 }}
    >
      {options.map((option) => {
        const active = mode === option.value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option.value)}
            style={{
              padding: "7px 12px",
              borderRadius: 6,
              border: "none",
              background: active ? C.raised : "transparent",
              color: active ? C.text : C.muted,
              fontSize: 13,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

interface NameModalProps {
  title: string;
  eyebrow: string;
  subtitle: string;
  label: string;
  placeholder: string;
  value: string;
  submitLabel: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  onCancel?: () => void;
  children?: ReactNode;
}

/** Inline modal that asks for a username. The submit button stays disabled until the name is long enough. */
function NameModal({
  title,
  eyebrow,
  subtitle,
  label,
  placeholder,
  value,
  submitLabel,
  onChange,
  onSubmit,
  onCancel,
  children,
}: NameModalProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const valid = value.trim().length >= MIN_NAME_LENGTH;

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 100,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
        background: "rgba(9, 11, 16, 0.88)",
        animation: "mcFade 0.16s ease-out",
      }}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (valid) onSubmit();
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape" && onCancel) {
            event.preventDefault();
            onCancel();
          }
        }}
        style={{
          width: "100%",
          maxWidth: 420,
          maxHeight: "92dvh",
          overflowY: "auto",
          background: C.panel,
          border: `1px solid ${C.borderStrong}`,
          borderRadius: 14,
          padding: "22px 20px 20px",
          boxShadow: "0 24px 60px rgba(0,0,0,0.55)",
        }}
      >
        <div style={{ ...sectionTitleStyle, marginBottom: 8, color: C.muted }}>{eyebrow}</div>
        <h2
          style={{
            margin: 0,
            fontSize: "clamp(20px, 5vw, 24px)",
            fontWeight: 700,
            letterSpacing: "-0.01em",
            lineHeight: 1.25,
            overflowWrap: "anywhere",
            color: C.text,
          }}
        >
          {title}
        </h2>
        <p style={{ margin: "8px 0 16px", fontSize: 13.5, lineHeight: 1.55, color: C.muted }}>{subtitle}</p>

        {children}

        <label
          htmlFor="mc-username"
          style={{ display: "block", marginBottom: 6, fontSize: 12, fontWeight: 700, color: C.muted }}
        >
          {label}
        </label>
        <input
          id="mc-username"
          ref={inputRef}
          type="text"
          value={value}
          maxLength={MAX_NAME_LENGTH}
          autoComplete="nickname"
          placeholder={placeholder}
          onChange={(event) => onChange(event.target.value)}
          style={{
            width: "100%",
            padding: "11px 12px",
            borderRadius: 8,
            border: `1px solid ${valid ? C.borderStrong : C.border}`,
            background: C.bg,
            color: C.text,
            fontSize: 15,
            outline: "none",
          }}
        />
        <div style={{ marginTop: 6, fontSize: 11.5, color: valid ? C.positive : C.faint }}>
          {valid ? "Looks good." : `At least ${MIN_NAME_LENGTH} characters required.`}
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 18 }}>
          <button
            type="submit"
            className="mc-btn"
            disabled={!valid}
            style={{ ...primaryButtonStyle, flex: "1 1 180px", cursor: valid ? "pointer" : "not-allowed" }}
          >
            {submitLabel}
          </button>
          {onCancel && (
            <button
              type="button"
              className="mc-btn"
              onClick={onCancel}
              style={{ ...buttonStyle, padding: "12px 18px" }}
            >
              Cancel
            </button>
          )}
        </div>
      </form>
    </div>
  );
}

function SubjectPicker({
  title,
  value,
  poolSizes,
  onChange,
}: {
  title: string;
  value: BlitzSubject;
  poolSizes: Record<BlitzSubject, number>;
  onChange: (subject: BlitzSubject) => void;
}) {
  return (
    <section style={{ marginBottom: 24 }}>
      <h2 style={sectionTitleStyle}>{title}</h2>
      <div style={choiceGridStyle}>
        {SUBJECTS.map((item) => {
          const active = item === value;
          const theme = SUBJECT_THEME[item];
          return (
            <button
              key={item}
              type="button"
              className="mc-btn"
              aria-pressed={active}
              onClick={() => onChange(item)}
              style={{
                ...cardStyle,
                textAlign: "left",
                cursor: "pointer",
                color: C.text,
                border: `1px solid ${active ? theme.accent : C.border}`,
                background: active ? `color-mix(in srgb, ${theme.accent} 10%, ${C.matte})` : C.matte,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ width: 7, height: 7, borderRadius: 2, background: theme.accent }} />
                <span style={{ fontSize: 15, fontWeight: 700 }}>{item}</span>
              </div>
              <div style={{ fontSize: 13, color: C.muted, marginTop: 6, lineHeight: 1.45 }}>{theme.blurb}</div>
              <div style={{ fontSize: 12, color: C.faint, marginTop: 8 }}>{poolSizes[item]} questions</div>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function EloSlider({ elo, onChange }: { elo: number; onChange: (elo: number) => void }) {
  const difficulty = getDifficulty(elo);
  return (
    <section style={{ marginBottom: 24 }}>
      <h2 style={sectionTitleStyle}>Opponent strength</h2>
      <div style={cardStyle}>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
          <div style={{ fontSize: 26, fontWeight: 700, fontFamily: MONO }}>
            {eloLabel(elo)} <span style={{ fontSize: 12, color: C.faint }}>ELO</span>
          </div>
          <span style={{ ...tagStyle, color: difficulty.color }}>{difficulty.tier}</span>
        </div>
        <input
          type="range"
          className="mc-range"
          min={ELO_MIN}
          max={ELO_MAX}
          step={ELO_STEP}
          value={elo}
          onChange={(event) => onChange(Number(event.target.value))}
          aria-label="Bot ELO"
          aria-valuetext={`${eloLabel(elo)}, ${difficulty.tier}`}
          style={{ marginTop: 10 }}
        />
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: C.faint, fontFamily: MONO }}>
          <span>400</span>
          <span>900</span>
          <span>1400</span>
          <span>1900</span>
          <span>2200+</span>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 18, marginTop: 14, fontSize: 12, color: C.muted }}>
          <span>
            Search depth: <strong style={{ color: C.text }}>{difficulty.depth} ply</strong>
          </span>
          <span>
            Random-move rate: <strong style={{ color: C.text }}>{Math.round(difficulty.blunderRate * 100)}%</strong>
          </span>
          <span>
            Capture search: <strong style={{ color: C.text }}>{difficulty.quiescence ? "On" : "Off"}</strong>
          </span>
        </div>
      </div>
    </section>
  );
}

function LifeIndicators({ lives }: { lives: number }) {
  return (
    <span
      role="img"
      aria-label={`${lives} of ${MAX_LIVES} lives remaining`}
      style={{ display: "inline-flex", alignItems: "center", gap: 4 }}
    >
      {Array.from({ length: MAX_LIVES }, (_, i) => (
        <svg key={i} width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
          <path
            d="M8 1.5 L14 3.8 V8 C14 11.4 11.4 13.6 8 15 C4.6 13.6 2 11.4 2 8 V3.8 Z"
            fill={i < lives ? "var(--game-tone)" : "none"}
            stroke={i < lives ? "var(--game-tone)" : "var(--m-faint)"}
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
        </svg>
      ))}
      <span style={{ marginLeft: 4, fontSize: 12, fontFamily: MONO, color: C.muted }}>
        {lives}/{MAX_LIVES}
      </span>
    </span>
  );
}

interface PlayerBarProps {
  name: string;
  detail: string;
  color: Color;
  lives: number | null;
  captured: PieceSymbol[];
  advantage: number;
  active: boolean;
}

function PlayerBar({ name, detail, color, lives, captured, advantage, active }: PlayerBarProps) {
  const opponent: Color = color === "w" ? "b" : "w";
  return (
    <div
      style={{
        background: C.matte,
        border: `1px solid ${active ? C.borderStrong : C.border}`,
        boxShadow: active ? "inset 3px 0 var(--game-tone)" : undefined,
        borderRadius: 8,
        padding: "8px 10px",
        margin: "6px 0",
      }}
    >
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
          <span
            aria-hidden="true"
            style={{
              width: 10,
              height: 10,
              borderRadius: 2,
              background: color === "w" ? "#F8FAFC" : "#2F2E2B",
              border: `1px solid ${C.borderStrong}`,
            }}
          />
          <span style={{ fontSize: 13, fontWeight: 600, overflowWrap: "anywhere" }}>{name}</span>
          <span style={{ fontSize: 12, color: C.faint }}>{detail}</span>
        </div>
        {lives !== null && <LifeIndicators lives={lives} />}
      </div>
      <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", minHeight: 18, marginTop: 4 }}>
        {captured.map((type, i) => (
          <span key={`${type}-${i}`} title={PIECE_NAMES[type]} style={{ width: 17, height: 17, marginRight: -3 }}>
            <ChessPiece type={type} color={opponent} silhouette />
          </span>
        ))}
        {advantage > 0 && (
          <span style={{ marginLeft: 8, fontSize: 12, fontWeight: 700, fontFamily: MONO, color: C.muted }}>
            +{advantage}
          </span>
        )}
      </div>
    </div>
  );
}

interface QuestionCardProps {
  question: ArenaQuestion;
  moveLabel: string;
  playerLabel: string;
  picked: number | null;
  onAnswer: (index: number) => void;
  onContinue: () => void;
}

function QuestionCard({ question, moveLabel, playerLabel, picked, onAnswer, onContinue }: QuestionCardProps) {
  // On a touchscreen the tap that makes a move is followed by a click, which lands on whatever has appeared under the finger.
  // Without this guard that click answered the question by itself. Keyboard activation (detail 0) is never blocked.
  const openedAt = useRef(0);
  useEffect(() => {
    openedAt.current = Date.now();
  }, []);
  const guardedAnswer = (index: number, event: ReactMouseEvent<HTMLButtonElement>) => {
    if (event.detail > 0 && Date.now() - openedAt.current < 600) return;
    onAnswer(index);
  };
  const answered = picked !== null;
  const wasCorrect = picked === question.correctIndex;
  const accent = "color-mix(in srgb, var(--game-ink) 35%, var(--m-heading))";
  return (
    <div
      role="dialog"
      aria-label="Answer to make your move"
      style={{
        gridArea: "1 / 1",
        zIndex: 10,
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        gap: 10,
        padding: "clamp(12px, 3vw, 24px)",
        background: C.panel,
        border: HAIRLINE,
        borderRadius: 12,
        boxShadow: "inset 0 3px var(--game-tone)",
        animation: "mcFade 0.16s ease-out",
      }}
    >
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 8 }}>
        <span style={{ ...tagStyle, color: accent }}>
          {question.subject} · {question.topic}
        </span>
        <span style={{ ...tagStyle, fontFamily: MONO }}>
          {playerLabel} · {moveLabel}
        </span>
      </div>
      <div style={{ fontSize: "clamp(15px, 2.2vw, 17px)", fontWeight: 600, lineHeight: 1.55, color: C.text }}>
        <MathText text={question.question} />
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
        {question.options.map((option, index) => {
          const isCorrect = answered && index === question.correctIndex;
          const isWrongPick = answered && index === picked && !wasCorrect;
          return (
            <button
              key={`${question.id}-${index}`}
              type="button"
              className="mc-btn mc-answer"
              data-result={index === picked ? (wasCorrect ? "good" : "bad") : undefined}
              disabled={answered}
              onClick={(event) => guardedAnswer(index, event)}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 12,
                width: "100%",
                textAlign: "left",
                padding: "10px 12px",
                borderRadius: 8,
                border: `1px solid ${isCorrect ? C.positive : isWrongPick ? C.negative : C.border}`,
                background: isCorrect ? "var(--m-good-bg)" : isWrongPick ? "var(--m-bad-bg)" : C.bg,
                color: C.text,
                fontSize: 14,
                lineHeight: 1.45,
                cursor: answered ? "default" : "pointer",
              }}
            >
              <span style={{ flex: "0 0 auto", width: 18, fontFamily: MONO, fontWeight: 700, color: C.faint }}>
                {isCorrect ? "✓" : isWrongPick ? "×" : LETTERS[index]}
              </span>
              <span style={{ minWidth: 0 }}>
                <MathText text={option} />
              </span>
            </button>
          );
        })}
      </div>
      {!answered && (
        <div style={{ textAlign: "center", fontSize: 12, color: C.faint }}>
          Press 1–4 or A–D. A correct answer plays the move; a wrong answer costs one life.
        </div>
      )}
      {answered && wasCorrect && (
        <div role="status" style={{ textAlign: "center", fontSize: 14, fontWeight: 700, color: C.positive }}>
          Correct. Playing your move.
        </div>
      )}
      {answered && !wasCorrect && (
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "center", gap: 12 }}>
          <span role="status" style={{ fontSize: 14, fontWeight: 700, color: C.negative }}>
            Incorrect. One life lost.
          </span>
          <button type="button" className="mc-btn" onClick={onContinue} style={buttonStyle}>
            Continue (Enter)
          </button>
        </div>
      )}
    </div>
  );
}

function PromotionPicker({
  color,
  onPick,
  onCancel,
}: {
  color: Color;
  onPick: (piece: PromotionPiece) => void;
  onCancel: () => void;
}) {
  return (
    <div
      role="dialog"
      aria-label="Choose a promotion piece"
      style={{
        gridArea: "1 / 1",
        zIndex: 10,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "rgba(9, 11, 16, 0.84)",
        borderRadius: 4,
        padding: 16,
      }}
    >
      <div style={{ ...cardStyle, width: "100%", maxWidth: 360, textAlign: "center" }}>
        <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 12 }}>Promote pawn</div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 8 }}>
          {PROMOTION_CHOICES.map((piece) => (
            <button
              key={piece}
              type="button"
              className="mc-btn"
              onClick={() => onPick(piece)}
              aria-label={`Promote to ${PIECE_NAMES[piece]}`}
              style={{
                aspectRatio: "1 / 1",
                padding: 4,
                border: HAIRLINE,
                borderRadius: 8,
                background: "#678C78",
                cursor: "pointer",
              }}
            >
              <ChessPiece type={piece} color={color} />
            </button>
          ))}
        </div>
        <div style={{ fontSize: 12, color: C.faint, margin: "10px 0" }}>Keys: Q, R, B, N. Esc cancels.</div>
        <button type="button" className="mc-btn" onClick={onCancel} style={buttonStyle}>
          Cancel
        </button>
      </div>
    </div>
  );
}

/* ================================================================== */
/*  Calculator (Mathematics)                                          */
/* ================================================================== */

type CalcOperator = "+" | "−" | "×" | "÷";
type CalcKey =
  | "0" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9"
  | "." | "=" | "C" | "Del"
  | CalcOperator;

interface CalcState {
  display: string;
  stored: number | null;
  operator: CalcOperator | null;
  fresh: boolean;
  history: string;
}

const CALC_INITIAL: CalcState = { display: "0", stored: null, operator: null, fresh: true, history: "" };

const CALC_LAYOUT: ReadonlyArray<{ key: CalcKey; span?: number }> = [
  { key: "C", span: 2 }, { key: "Del" }, { key: "÷" },
  { key: "7" }, { key: "8" }, { key: "9" }, { key: "×" },
  { key: "4" }, { key: "5" }, { key: "6" }, { key: "−" },
  { key: "1" }, { key: "2" }, { key: "3" }, { key: "+" },
  { key: "0" }, { key: "." }, { key: "=", span: 2 },
];

function formatNumber(value: number): string {
  if (!Number.isFinite(value)) return "Error";
  if (value === 0) return "0";
  const rounded = Number(value.toPrecision(12));
  const text = String(rounded);
  return text.length > 14 ? rounded.toExponential(6) : text;
}

function compute(a: number, b: number, operator: CalcOperator): number {
  if (operator === "+") return a + b;
  if (operator === "−") return a - b;
  if (operator === "×") return a * b;
  return b === 0 ? Number.NaN : a / b;
}

function calculate(previous: CalcState, key: CalcKey): CalcState {
  let state = previous;
  if (state.display === "Error") {
    if (key === "+" || key === "−" || key === "×" || key === "÷" || key === "=") return state;
    state = CALC_INITIAL;
  }
  if (key === "C") return CALC_INITIAL;
  if (key === "Del") {
    if (state.fresh) return state;
    const next = state.display.slice(0, -1);
    return { ...state, display: next === "" || next === "-" ? "0" : next };
  }
  if (key === ".") {
    if (state.fresh) {
      return { ...state, display: "0.", fresh: false, history: state.operator ? state.history : "" };
    }
    return state.display.includes(".") ? state : { ...state, display: `${state.display}.` };
  }
  if (key >= "0" && key <= "9") {
    if (state.fresh) {
      return { ...state, display: key, fresh: false, history: state.operator ? state.history : "" };
    }
    if (state.display === "0") return { ...state, display: key };
    if (state.display.replace(/[-.]/g, "").length >= 12) return state;
    return { ...state, display: state.display + key };
  }
  const current = Number(state.display);
  if (key === "=") {
    if (state.operator === null || state.stored === null) return { ...state, fresh: true };
    return {
      display: formatNumber(compute(state.stored, current, state.operator)),
      stored: null,
      operator: null,
      fresh: true,
      history: `${formatNumber(state.stored)} ${state.operator} ${formatNumber(current)} =`,
    };
  }
  const operator = key as CalcOperator;
  let stored = current;
  if (state.operator !== null && state.stored !== null) {
    stored = state.fresh ? state.stored : compute(state.stored, current, state.operator);
  }
  if (!Number.isFinite(stored)) return { ...CALC_INITIAL, display: "Error" };
  return {
    display: formatNumber(stored),
    stored,
    operator,
    fresh: true,
    history: `${formatNumber(stored)} ${operator}`,
  };
}

function keyboardToCalcKey(key: string): CalcKey | null {
  if (/^[0-9]$/.test(key)) return key as CalcKey;
  if (key === "." || key === "+") return key;
  if (key === "-") return "−";
  if (key === "*" || key.toLowerCase() === "x") return "×";
  if (key === "/") return "÷";
  if (key === "=" || key === "Enter") return "=";
  if (key === "Backspace") return "Del";
  if (key === "Delete" || key.toLowerCase() === "c") return "C";
  return null;
}

function Calculator({ keyboardEnabled }: { keyboardEnabled: boolean }) {
  const [calc, setCalc] = useState<CalcState>(CALC_INITIAL);

  useEffect(() => {
    if (!keyboardEnabled) return undefined;
    const listener = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
      if (event.key === "Enter" && target?.tagName === "BUTTON") return;
      const key = keyboardToCalcKey(event.key);
      if (!key) return;
      event.preventDefault();
      setCalc((state) => calculate(state, key));
    };
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, [keyboardEnabled]);

  return (
    <div style={{ ...cardStyle, padding: 12 }}>
      <h2 style={sectionTitleStyle}>Calculator</h2>
      <div
        aria-live="polite"
        style={{
          background: C.bg,
          border: HAIRLINE,
          borderRadius: 8,
          padding: "8px 10px",
          textAlign: "right",
          fontFamily: MONO,
          marginBottom: 8,
        }}
      >
        <div style={{ minHeight: 16, fontSize: 12, color: C.faint, overflow: "hidden", whiteSpace: "nowrap" }}>
          {calc.history}
        </div>
        <div style={{ fontSize: 22, fontWeight: 700, overflowX: "auto", whiteSpace: "nowrap" }}>{calc.display}</div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 6 }}>
        {CALC_LAYOUT.map(({ key, span }) => (
          <button
            key={key}
            type="button"
            className="mc-btn"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => setCalc((state) => calculate(state, key))}
            aria-label={key === "Del" ? "Backspace" : key === "C" ? "Clear" : key}
            style={{
              ...buttonStyle,
              gridColumn: span ? `span ${span}` : undefined,
              height: 38,
              padding: 0,
              fontFamily: MONO,
              fontSize: 15,
              background: key === "=" ? C.raised : C.panel,
            }}
          >
            {key}
          </button>
        ))}
      </div>
    </div>
  );
}

/* ================================================================== */
/*  Main component                                                    */
/* ================================================================== */

const FULL_LIVES: Record<Color, number> = { w: MAX_LIVES, b: MAX_LIVES };
const EMPTY_STATS: Record<Color, PlayerStats> = {
  w: { attempted: 0, correct: 0 },
  b: { attempted: 0, correct: 0 },
};
const NO_CAPTURES: Record<Color, PieceSymbol[]> = { w: [], b: [] };

/** Classic chess shares the same board, legal targets, promotion picker and sounds as revision. */
function FriendMatch({ invite, theme, back, revise, play }: {
  invite: string; theme: BoardThemeName; back: () => void; revise: () => void; play: (sound: SoundName) => void;
}) {
  const { session, act, busy, error, offline, resume } = useFriendGame(invite);
  const [selected, select] = useState<Square | null>(null);
  const [promotion, promote] = useState<[Square, Square] | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [copied, setCopied] = useState(false);
  const [flip, setFlip] = useState(false);
  const state = session?.state;
  const game = useMemo(() => replay(state?.moves ?? []), [state]);
  const history = useMemo(() => game.history({ verbose: true }), [game]);
  const last = history.at(-1);
  const turn = game.turn();
  const orientation = session?.color ?? (flip ? turn : "w");
  const targets = useMemo(() => selected ? game.moves({ square: selected, verbose: true }) : [], [game, selected]);
  const outcome = state?.resigned
    ? { title: state.resigned === "w" ? "Black wins" : "White wins", detail: "By resignation." }
    : detectGameOver(game, "friend");
  const previous = useRef(0);
  useEffect(() => {
    if (history.length > previous.current) play(outcome ? "end" : game.inCheck() ? "check" : last?.captured ? "capture" : "move");
    previous.current = history.length;
    select(null);
    promote(null);
    setConfirm(false);
  }, [game]);
  const control = "mc-btn rounded-xl border border-[color:var(--m-border)] bg-[color:var(--m-surface)] px-4 py-2 text-sm font-semibold";
  const message = <p role="alert" className="text-sm text-[color:var(--m-error-text)]">{error || (offline ? "Connection lost. Reconnecting…" : "")}</p>;
  const header = (
    <header className="mx-auto flex max-w-4xl items-center justify-between gap-2 px-3 py-2">
      <button className={control} onClick={back} disabled={busy}>← Back</button>
      <h1 className="text-lg font-semibold">Play with a Friend</h1>
      <More />
    </header>
  );
  if (!session || !state) return <>{header}
    <main className="mx-auto mt-8 flex max-w-lg flex-col gap-4 px-4 pb-8">
      <section className="game-result rounded-2xl bg-[color:var(--m-surface)] p-5">
        <h2 className="text-2xl font-bold">{invite ? "You’re invited" : "Classic chess"}</h2>
        <p className="my-2 text-sm leading-relaxed text-[color:var(--m-muted)]">
          {invite ? "Join as Black, or return to your seat on this browser." : "Play a full game without quizzes. Share one board or invite a friend to play online."}
        </p>
        <button disabled={busy} className="btn-chunk mt-3 w-full" onClick={() => act(invite ? "join" : "create")}>
          {busy ? "Connecting…" : invite ? "Join game" : "Create online game"}
        </button>
        {!invite && resume && <button className={control + " mt-2 w-full"} disabled={busy} onClick={() => act("read")}>Resume last online game</button>}
        <p className="mt-3 text-xs leading-relaxed text-[color:var(--m-muted)]">Anyone with the invitation can take the open seat. The server stores moves and anonymous seat IDs. Games expire after 24 hours of inactivity. Return using the same browser.</p>
        {message}
      </section>
      {!invite && <>
        <button className={control + " text-left"} disabled={busy} onClick={() => act("local")}>Pass and play
          <span className="block font-normal text-[color:var(--m-muted)]">Two players on this device</span>
        </button>
        <button className={control + " text-left"} disabled={busy} onClick={revise}>Revision match
          <span className="block font-normal text-[color:var(--m-muted)]">Take turns answering questions to unlock moves</span>
        </button>
      </>}
    </main>
  </>;
  const link = shareOrigin() + "/chess/" + session.room;
  const interactive = !busy && !offline && !promotion && !outcome && state.joined && (!session.color || session.color === turn);
  const status = outcome ? outcome.title + " · " + outcome.detail : !state.joined ? "Waiting for your friend" :
    (session.color ? (turn === session.color ? "Your turn" : "Friend’s turn") : COLOR_NAMES[turn] + " to move") + (game.inCheck() ? " · Check!" : "");
  const move = (from: Square, to: Square, piece?: PromotionPiece) => {
    if (!piece && game.get(from)?.type === "p" && /[18]$/.test(to)) { promote([from,to]); return; }
    promote(null);
    void act("move", from + to + (piece || ""));
  };
  return <>{header}
    <main className="mc-arena px-3 pb-8">
      <section className="mc-board-column">
        <div role="status" className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[color:var(--m-surface)] p-3">
          <strong>{status}</strong>
          <span className="text-sm">{session.color ? "You play " + COLOR_NAMES[session.color] : "Pass and play"}</span>
        </div>
        <div className="grid">
          <div className="col-start-1 row-start-1 min-w-0">
            <Board position={game} orientation={orientation} theme={theme} selected={selected}
              targets={targets} lastMove={last || null} pending={null} interactive={interactive}
              onSelect={select} onMove={move} />
          </div>
          {promotion && <PromotionPicker color={turn} onPick={p => move(...promotion,p)} onCancel={() => promote(null)} />}
        </div>
        {message}
      </section>
      <aside className="flex w-full max-w-sm flex-col gap-3 md:max-w-xs">
        {session.room && (
          <div className="rounded-xl bg-[color:var(--m-surface)] p-4">
            <h2 className="font-semibold">{state.joined ? "Match link" : "Invite a friend to play Black"}</h2>
            <input aria-label="Invitation link" readOnly value={link} onFocus={e => e.target.select()}
              className="my-3 min-h-11 w-full rounded-lg bg-[color:var(--m-canvas)] p-2 text-sm" />
            <button className="btn-chunk w-full" onClick={async () => {
              try { await navigator.clipboard.writeText(link); setCopied(true); }
              catch { document.querySelector<HTMLInputElement>('[aria-label="Invitation link"]')?.select(); }
            }}>{copied ? "Link copied ✓" : "Copy invite link"}</button>
          </div>
        )}
        {outcome && <button className="btn-chunk" disabled={busy || !!state.rematch && state.rematch === session.color} onClick={() => act("rematch")}>
          {state.rematch ? state.rematch === session.color ? "Waiting for rematch…" : "Accept rematch" : "Rematch"}
        </button>}
        {state.joined && <div className="rounded-xl bg-[color:var(--m-surface)] p-4">
          <h2 className="font-semibold">Moves</h2>
          {history.length === 0 && <p className="mt-1 text-sm">Tap a piece to see legal moves. Tap a dot or drag to move.</p>}
          <div className="mt-2 flex max-h-48 flex-col-reverse overflow-auto font-mono text-sm">
            {history.filter((_,i) => i%2 === 0).map((m,i) => (
              <div key={i} className="grid grid-cols-3 py-1"><span>{i+1}.</span><span>{m.san}</span><span>{history[i*2+1]?.san}</span></div>
            )).reverse()}
          </div>
        </div>}
        {!session.room && <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={flip} onChange={() => setFlip(!flip)} /> Flip after each move</label>}
        {!outcome && state.joined && <button disabled={busy} className={control} onClick={() => confirm ? act("resign") : setConfirm(true)}>
          {confirm ? "Confirm resignation" : "Resign"}
        </button>}
        {confirm && <button className={control} onClick={() => setConfirm(false)}>Keep playing</button>}
      </aside>
    </main>
  </>;
}

export default function ChessRevisionGame({ onClose, onAskAI, initialSubject }: ChessRevisionGameProps) {
  const startWord = (initialSubject ? getSubject(initialSubject).game.word : "Biology") as BlitzSubject;
  const [screen, setScreen] = useState<Screen>("lobby");
  const [params] = useState(() => new URLSearchParams(location.search));
  const [friends, setFriends] = useState<string | null>(() => currentRoute().room ||
    new URLSearchParams(location.hash.slice(1)).get("room") ||
    (["online","local"].includes(params.get("mode") ?? "") ? "" : null));
  const round = useRef(params.get("game"));
  const word = (key: string) => SUBJECTS.find(s => s === params.get(key)) ?? startWord;
  const [mode, setMode] = useState<GameMode>(params.get("mode") === "revision" ? "friend" : "bot");
  const [subjects, setSubjects] = useState<Record<Color, BlitzSubject>>({ w: word("white"), b: word("black") });
  const [elo, setElo] = useState(() => {
    const n = Number(params.get("elo"));
    return n >= ELO_MIN && n <= ELO_MAX && !(n % ELO_STEP) ? n : 1000;
  });
  const [boardTheme, setBoardTheme] = useState<BoardThemeName>(params.get("theme") === "green" ? "green" : "slate");
  const [autoFlip, setAutoFlip] = useState(params.get("flip") !== "off");
  const [orientation, setOrientation] = useState<Color>("w");

  const [fen, setFen] = useState<string>(() => new Chess().fen());
  const [startFen, setStartFen] = useState<string>(() => new Chess().fen());
  const [history, setHistory] = useState<string[]>([]);
  const [captured, setCaptured] = useState<Record<Color, PieceSymbol[]>>(NO_CAPTURES);
  const [lastMove, setLastMove] = useState<Move | null>(null);
  const [selected, setSelected] = useState<Square | null>(null);
  const [phase, setPhase] = useState<Phase>("ready");
  const [promotion, setPromotion] = useState<{ from: Square; to: Square } | null>(null);
  const [pending, setPending] = useState<PendingMove | null>(null);
  const [question, setQuestion] = useState<ArenaQuestion | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [lives, setLives] = useState<Record<Color, number>>(FULL_LIVES);
  const [stats, setStats] = useState<Record<Color, PlayerStats>>(EMPTY_STATS);
  const [missed, setMissed] = useState<MissedRecord[]>([]);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [notice, setNotice] = useState("");
  const [confirming, setConfirming] = useState<"resign" | "back" | "mode" | null>(null);
  const [muted, setMuted] = useState<boolean>(readMuted);
  const [share, setShare] = useState<{ copied: boolean; link: string | null }>({ copied: false, link: null });
  const [aiReplies, setAiReplies] = useState<Record<string, AiReply>>({});

  /* Friend mode: usernames, the "enter friend board" modal and the "accept challenge" modal. */
  const [playerName, setPlayerName] = useState("");
  const [whiteName, setWhiteName] = useState("White");
  const [blackName, setBlackName] = useState("Black");
  const [nameModal, setNameModal] = useState(params.get("mode") === "revision-setup");
  const [nameDraft, setNameDraft] = useState(readStoredName);
  const [modalSubject, setModalSubject] = useState<BlitzSubject>(word("white"));
  const [joinInvite, setJoinInvite] = useState<JoinInvite | null>(null);

  const gameRef = useRef<Chess>(new Chess());
  const decksRef = useRef<Record<BlitzSubject, Deck>>(createDecks());
  const baselineRef = useRef<Record<Color, PieceSymbol[]>>(NO_CAPTURES);
  const timersRef = useRef<number[]>([]);
  const answerLockRef = useRef(false);
  const gateIdRef = useRef(0);
  const matchIdRef = useRef(0);
  const autoFlipRef = useRef(autoFlip);
  const audioRef = useRef<AudioContext | null>(null);
  const mutedRef = useRef(muted);
  const aiAbortRef = useRef<AbortController[]>([]);
  const keyHandlerRef = useRef<(event: KeyboardEvent) => void>(() => undefined);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const position = useMemo(() => new Chess(fen), [fen]);
  const targets = useMemo<Move[]>(
    () => (selected ? position.moves({ square: selected, verbose: true }) : []),
    [position, selected],
  );
  const poolSizes = useMemo<Record<BlitzSubject, number>>(
    () => ({
      Biology: getSubjectPool("Biology").length,
      Chemistry: getSubjectPool("Chemistry").length,
      Mathematics: getSubjectPool("Mathematics").length,
      Physics: getSubjectPool("Physics").length,
      "Further Maths": getSubjectPool("Further Maths").length,
      "Computer Science": getSubjectPool("Computer Science").length,
      Economics: getSubjectPool("Economics").length,
    }),
    [],
  );

  const turn = position.turn();
  const difficulty = getDifficulty(elo);
  const activeSubject = mode === "friend" ? subjects[turn] : subjects.w;
  const totalAttempted = stats.w.attempted + stats.b.attempted;
  const inProgress = screen === "arena" && phase !== "over" && history.length + totalAttempted > 0;
  const modalOpen = nameModal || joinInvite !== null;

  /* ---------------- timers and sound ---------------- */

  const clearTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };

  const schedule = (task: () => void, delay: number) => {
    timersRef.current.push(window.setTimeout(task, delay));
  };

  const play = (name: SoundName) => {
    if (mutedRef.current || typeof window === "undefined") return;
    try {
      if (!audioRef.current) {
        const legacy = window as Window & { webkitAudioContext?: typeof AudioContext };
        const AudioCtor = window.AudioContext || legacy.webkitAudioContext;
        if (!AudioCtor) return;
        audioRef.current = new AudioCtor();
      }
      const ctx = audioRef.current;
      if (ctx.state === "suspended") void ctx.resume();
      synthesise(ctx, name);
    } catch {
      /* Audio is optional: the match continues silently if the browser blocks it. */
    }
  };

  const toggleMuted = () => {
    const next = !mutedRef.current;
    mutedRef.current = next;
    setMuted(next);
    try {
      window.localStorage.setItem(MUTE_KEY, String(next));
    } catch {
      /* Storage can be unavailable in private browsing; keep the in-memory value. */
    }
  };

  useEffect(
    () => () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
      aiAbortRef.current.forEach((controller) => controller.abort());
      aiAbortRef.current = [];
      if (audioRef.current) {
        void audioRef.current.close();
        audioRef.current = null;
      }
    },
    [],
  );

  useEffect(() => {
    if (!confirming) return undefined;
    const id = window.setTimeout(() => setConfirming(null), 3000);
    return () => window.clearTimeout(id);
  }, [confirming]);

  useEffect(() => {
    if (!share.copied) return undefined;
    const id = window.setTimeout(() => setShare({ copied: false, link: null }), 2600);
    return () => window.clearTimeout(id);
  }, [share.copied]);

  useEffect(() => {
    rootRef.current?.scrollTo({ top: 0 });
  }, [screen]);

  /* ---------------- match flow ---------------- */

  const clearGate = () => {
    setPending(null);
    setQuestion(null);
    setPicked(null);
    setPromotion(null);
    setSelected(null);
  };

  const finishMatch = (result: Outcome, delay: number) => {
    clearTimers();
    setPhase("over");
    setOutcome(result);
    setNotice(`${result.title}. ${result.detail}`);
    setConfirming(null);
    setSelected(null);
    play("end");
    if (delay > 0) {
      schedule(() => setScreen("summary"), delay);
    } else {
      clearGate();
      setScreen("summary");
    }
  };

  const startMatch = (challenge?: Challenge, setup?: MatchSetup) => {
    clearTimers();
    const nextMode: GameMode = setup?.mode ?? (challenge ? "friend" : mode);
    if (!challenge) {
      round.current = crypto.randomUUID();
      updateQuery({ mode:nextMode === "friend" ? "revision" : "bot", game:round.current,
        white:setup?.mode === "friend" ? modalSubject : subjects.w,
        black:setup?.mode === "friend" ? modalSubject : subjects.b, elo, theme:boardTheme,
        host:null, fen:null, sub:null });
    }
    const game = challenge ? new Chess(challenge.fen) : new Chess();
    gameRef.current = game;
    baselineRef.current = { w: missingPieces(game, "b"), b: missingPieces(game, "w") };
    matchIdRef.current += 1;
    answerLockRef.current = false;
    if (challenge) {
      setMode("friend");
      setSubjects(challenge.subjects);
    } else {
      if (setup?.mode) setMode(setup.mode);
      if (window.location.hash.startsWith(`#${HASH_KEY}`)) {
        window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
      }
    }
    if (setup?.white !== undefined) setWhiteName(setup.white);
    if (setup?.black !== undefined) setBlackName(setup.black);
    clearGate();
    setFen(game.fen());
    setStartFen(game.fen());
    setHistory([]);
    setCaptured(capturedPieces(game, baselineRef.current));
    setLastMove(null);
    setLives(challenge ? challenge.lives : FULL_LIVES);
    setStats(EMPTY_STATS);
    setMissed([]);
    setAiReplies({});
    setShare({ copied: false, link: null });
    setOutcome(null);
    setConfirming(null);
    setOrientation(setup?.orient ?? (nextMode === "friend" && autoFlipRef.current ? game.turn() : "w"));
    setNotice(`${COLOR_NAMES[game.turn()]} to move. Drag a piece, or click it and then a destination.`);
    setPhase("ready");
    setScreen("arena");
    const over = detectGameOver(game, nextMode);
    if (over) finishMatch(over, 0);
  };

  // Only local games use tab snapshots. Online rooms always read the server.
  const snapshot = {startFen, history, stats, missed, lives, outcome, orientation, whiteName, blackName,
    playerName, phase, pending, question, promotion, notice, selected, subjects, mode};
  useEffect(() => {
    if (friends !== null || !round.current || screen === "lobby" || phase === "resolving") return;
    saveRound("revision." + round.current, snapshot);
  }, [screen, phase, history, orientation, selected, friends, lives, outcome]);
  useEffect(() => {
    if (friends !== null || params.has("host") || params.has("fen")) return;
    if (screen === "lobby" && !nameModal && !round.current && !location.hash) {
      updateQuery({white:subjects.w, black:subjects.b, elo, theme:boardTheme,
        mode:mode === "friend" ? "revision" : "bot",flip:autoFlip ? null : "off"},true);
    }
  }, [elo, subjects, boardTheme, autoFlip, mode, nameModal, screen, friends]);
  useEffect(() => {
    if (friends !== null) return;
    if (round.current) {
      const saved = readRound<typeof snapshot>("revision." + round.current);
      if (saved) {
        const game = new Chess(saved.startFen);
        baselineRef.current = {w:missingPieces(game,"b"),b:missingPieces(game,"w")};
        for (const san of saved.history) game.move(san);
        gameRef.current = game;
        setStartFen(saved.startFen); setHistory(saved.history); setFen(game.fen());
        setCaptured(capturedPieces(game,baselineRef.current)); setLastMove(game.history({verbose:true}).at(-1) ?? null);
        setStats(saved.stats); setMissed(saved.missed); setLives(saved.lives); setOutcome(saved.outcome);
        setOrientation(saved.orientation); setWhiteName(saved.whiteName); setBlackName(saved.blackName);
        setPlayerName(saved.playerName); setSubjects(saved.subjects); setMode(saved.mode);
        setQuestion(saved.question); setPending(saved.pending); setPromotion(saved.promotion);
        setSelected(saved.selected); setNotice(saved.notice); setPhase(saved.phase);
        setScreen(saved.outcome ? "summary" : "arena");
        if (saved.phase === "waiting") {
          if (saved.mode === "bot") schedule(runBot,300);
          else { if (autoFlip) setOrientation(game.turn()); setPhase("ready"); }
        }
      } else {
        // Opening another player's practice setup starts a private game here.
        setScreen("arena");
        setNotice("White to move. Select a piece to see legal moves.");
      }
      return;
    }
    if (params.get("mode") === "friend" || params.has("host")) {
      const host = (params.get("host") ?? "").trim().slice(0, MAX_NAME_LENGTH) || "Your friend";
      const sub = SUBJECTS.find((item) => item === params.get("sub")) ?? "Biology";
      let sharedFen = new Chess().fen();
      const rawFen = params.get("fen");
      if (rawFen) {
        try {
          new Chess(rawFen);
          sharedFen = rawFen;
        } catch {
          /* An invalid position falls back to the starting position. */
        }
      }
      const sideToMove = new Chess(sharedFen).turn();
      // The host has just moved, so the host plays the side that is NOT to move; the recipient plays the side to move.
      const hostColor: Color = sideToMove === "w" ? "b" : "w";
      const mine: Color = sideToMove;
      setPlayerName("");
      setNameDraft(readStoredName());
      setJoinInvite({ host, hostColor });
      startMatch(
        { fen: sharedFen, subjects: { w: sub, b: sub }, lives: FULL_LIVES },
        {
          mode: "friend",
          white: hostColor === "w" ? host : "Challenger",
          black: hostColor === "b" ? host : "Challenger",
          orient: mine,
        },
      );
      setNotice(`You are playing ${host}. Enter your username to accept the challenge.`);
      return;
    }
    const challenge = readChallenge(window.location.hash);
    if (challenge) startMatch(challenge);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const goToLobby = () => {
    round.current = null;
    navigate("/chess?mode=bot&white=" + encodeURIComponent(subjects.w) + "&elo=" + elo);
    setMode("bot");
    clearTimers();
    clearGate();
    setConfirming(null);
    setScreen("lobby");
  };

  const commitToBoard = (move: Move) => {
    const game = gameRef.current;
    setFen(game.fen());
    setHistory(game.history());
    setCaptured(capturedPieces(game, baselineRef.current));
    setLastMove(move);
    setShare({ copied: false, link: null });
    play(game.inCheck() ? "check" : move.captured ? "capture" : "move");
  };

  const runBot = () => {
    const game = gameRef.current;
    const choice = chooseBotMove(game, elo);
    if (!choice) {
      const over = detectGameOver(game, "bot");
      if (over) finishMatch(over, 1400);
      return;
    }
    const move = game.move({ from: choice.from, to: choice.to, promotion: choice.promotion });
    commitToBoard(move);
    const over = detectGameOver(game, "bot");
    if (over) {
      finishMatch(over, 1400);
      return;
    }
    setNotice(
      game.inCheck() ? `Mobic Bot played ${move.san}. You are in check.` : `Mobic Bot played ${move.san}. Your move.`,
    );
    setPhase("ready");
  };

  const openQuestion = (move: Move) => {
    const subject = mode === "friend" ? subjects[move.color] : subjects.w;
    gateIdRef.current += 1;
    answerLockRef.current = false;
    setSelected(null);
    setPromotion(null);
    setPicked(null);
    setPending({ id: gateIdRef.current, from: move.from, to: move.to, promotion: move.promotion, san: move.san });
    setQuestion(drawFromDeck(decksRef.current[subject]));
    setNotice(`Answer correctly to play ${move.san}.`);
    setPhase("question");
  };

  const dismissWrongAnswer = () => {
    clearTimers();
    clearGate();
    setNotice(`Move cancelled. It is still ${COLOR_NAMES[gameRef.current.turn()]}'s turn.`);
    setPhase("ready");
  };

  const answer = (index: number) => {
    if (phase !== "question" || !question || !pending || answerLockRef.current) return;
    answerLockRef.current = true;
    const mover = gameRef.current.turn();
    const correct = index === question.correctIndex;
    const course = subjectFromGameWord(question.subject);
    if (course) recordEvidence({ subject: course, topic: (question as { topic?: string }).topic, text: String((question as { prompt?: string; question?: string }).prompt ?? (question as { question?: string }).question ?? ""), src: "chess", got: correct ? 1 : 0, max: 1 });
    setPicked(index);
    setPhase("resolving");
    setStats((current) => ({
      ...current,
      [mover]: {
        attempted: current[mover].attempted + 1,
        correct: current[mover].correct + (correct ? 1 : 0),
      },
    }));

    if (correct) {
      play("correct");
      const chosen = pending;
      schedule(() => {
        const game = gameRef.current;
        const move = game.move({ from: chosen.from, to: chosen.to, promotion: chosen.promotion });
        clearGate();
        commitToBoard(move);
        const over = detectGameOver(game, mode);
        if (over) {
          finishMatch(over, 1400);
          return;
        }
        if (mode === "bot") {
          setPhase("waiting");
          setNotice(`You played ${move.san}. Mobic Bot is thinking.`);
          schedule(runBot, 300);
          return;
        }
        const next = game.turn();
        setNotice(
          `${COLOR_NAMES[move.color]} played ${move.san}. ${COLOR_NAMES[next]} to move${game.inCheck() ? " (in check)" : ""}. Use Copy Link to send the updated position.`,
        );
        if (autoFlipRef.current) {
          setPhase("waiting");
          schedule(() => {
            if (autoFlipRef.current) setOrientation(next);
            setPhase("ready");
          }, 650);
        } else {
          setPhase("ready");
        }
      }, 450);
      return;
    }

    const remaining = lives[mover] - 1;
    setLives((current) => ({ ...current, [mover]: remaining }));
    setMissed((list) => [
      ...list,
      {
        key: `${matchIdRef.current}-${question.id}-${list.length}`,
        player: mover,
        subject: question.subject,
        topic: question.topic,
        question: question.question,
        options: question.options,
        pickedIndex: index,
        correctIndex: question.correctIndex,
        moveLabel: pending.san,
      },
    ]);
    if (remaining <= 0) {
      const winner: Color = mover === "w" ? "b" : "w";
      finishMatch(
        {
          kind: "lives",
          winner,
          title: winnerTitle(winner, mode),
          detail: `${mode === "bot" ? "You" : COLOR_NAMES[mover]} used all ${MAX_LIVES} lives.`,
        },
        0,
      );
      return;
    }
    play("wrong");
    schedule(dismissWrongAnswer, 2600);
  };

  const attemptMove = (from: Square, to: Square) => {
    if (phase !== "ready" || joinInvite) return;
    const matches = position.moves({ square: from, verbose: true }).filter((move) => move.to === to);
    if (matches.length === 0) return;
    if (matches[0].promotion) {
      setSelected(null);
      setPromotion({ from, to });
      setPhase("promotion");
      setNotice("Choose a promotion piece.");
      return;
    }
    openQuestion(matches[0]);
  };

  const pickPromotion = (piece: PromotionPiece) => {
    if (!promotion) return;
    const move = position
      .moves({ square: promotion.from, verbose: true })
      .find((m) => m.to === promotion.to && m.promotion === piece);
    if (move) openQuestion(move);
  };

  const cancelPromotion = () => {
    setPromotion(null);
    setSelected(null);
    setPhase("ready");
    setNotice("Promotion cancelled.");
  };

  const resign = () => {
    if (phase === "over") return;
    if (confirming !== "resign") {
      setConfirming("resign");
      return;
    }
    const loser: Color = mode === "bot" ? "w" : gameRef.current.turn();
    const winner: Color = loser === "w" ? "b" : "w";
    finishMatch(
      {
        kind: "resign",
        winner,
        title: winnerTitle(winner, mode),
        detail: `${mode === "bot" ? "You" : COLOR_NAMES[loser]} resigned.`,
      },
      0,
    );
  };

  const leaveArena = () => {
    if (inProgress && confirming !== "back") {
      setConfirming("back");
      return;
    }
    goToLobby();
  };

  const openFriendModal = () => {
    setNameDraft(playerName || readStoredName());
    setModalSubject(subjects.w);
    setNameModal(true);
  };

  const changeMode = (next: GameMode) => {
    if (next === mode && next !== "friend") return;
    if (screen === "arena") {
      if (inProgress && confirming !== "mode") {
        setConfirming("mode");
        setNotice("Select the other mode again to abandon this match.");
        return;
      }
      goToLobby();
    }
    if (next === "friend") {
      navigate("/chess?mode=online&theme=" + boardTheme);
      setFriends("");
      return;
    }
    setMode(next);
  };

  /** "Enter Friend Board": confirm the host username and open the Friend Mode board. */
  const confirmHostName = () => {
    const name = nameDraft.trim().slice(0, MAX_NAME_LENGTH);
    if (name.length < MIN_NAME_LENGTH) return;
    setPlayerName(name);
    setSubjects({ w: modalSubject, b: modalSubject });
    setNameModal(false);
    startMatch(undefined, { mode: "friend", white: name, black: "Friend", orient: "w" });
  };

  /** "Accept Challenge": confirm the recipient username and unlock the board. */
  const acceptChallenge = () => {
    if (!joinInvite) return;
    const name = nameDraft.trim().slice(0, MAX_NAME_LENGTH);
    if (name.length < MIN_NAME_LENGTH) return;
    const mine: Color = joinInvite.hostColor === "w" ? "b" : "w";
    setPlayerName(name);
    if (mine === "w") setWhiteName(name);
    else setBlackName(name);
    setOrientation(mine);
    setNotice(
      `${name}, you are playing ${joinInvite.host}. ${COLOR_NAMES[gameRef.current.turn()]} to move. Drag a piece, or click it and then a destination.`,
    );
    setJoinInvite(null);
  };

  const toggleAutoFlip = () => {
    const next = !autoFlipRef.current;
    autoFlipRef.current = next;
    setAutoFlip(next);
    if (next) setOrientation(gameRef.current.turn());
  };

  const copyChallenge = async () => {
    if (!playerName) return;
    const link = buildFriendLink(playerName, subjects.w, fen);
    try {
      await navigator.clipboard.writeText(link);
      setShare({ copied: true, link: null });
    } catch {
      setShare({ copied: false, link });
    }
  };

  const askAI = async (record: MissedRecord) => {
    const optionList = record.options.map((option, i) => `${LETTERS[i]}) ${option}`).join("\n");
    const prompt =
      `I got this A-Level ${record.subject} question (${record.topic}) wrong in Mobic AI Chess Revision.\n\n` +
      `Question: ${record.question}\n\nOptions:\n${optionList}\n\n` +
      `My answer: ${LETTERS[record.pickedIndex]}) ${record.options[record.pickedIndex]}\n` +
      `Correct answer: ${LETTERS[record.correctIndex]}) ${record.options[record.correctIndex]}\n\n` +
      "Please explain why the correct answer is right, why my choice is wrong, and then give me one similar exam-style question to check my understanding.";

    if (onAskAI) {
      onAskAI(prompt);
      return;
    }

    const controller = new AbortController();
    aiAbortRef.current.push(controller);
    const update = (reply: AiReply) => setAiReplies((current) => ({ ...current, [record.key]: reply }));
    update({ status: "loading", text: "" });
    try {
      const text = await requestExplanation(
        prompt,
        controller.signal,
        (partial) => update({ status: "loading", text: partial }),
        subjectFromGameWord(record.subject) ?? undefined,
      );
      update({ status: "done", text });
    } catch {
      if (!controller.signal.aborted) {
        update({ status: "error", text: "The explanation could not be loaded. Please try again." });
      }
    } finally {
      aiAbortRef.current = aiAbortRef.current.filter((item) => item !== controller);
    }
  };

  /* ---------------- keyboard shortcuts ---------------- */

  useEffect(() => {
    keyHandlerRef.current = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
      // The username modals own the keyboard while they are open.
      if (nameModal || joinInvite || friends !== null) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
      const key = event.key.toLowerCase();
      const onButton = target?.tagName === "BUTTON";

      if (screen === "lobby") {
        const subject: BlitzSubject | null =
          key === "b" ? "Biology" : key === "c" ? "Chemistry" : key === "m" ? "Mathematics" : null;
        if (subject) setSubjects((current) => ({ ...current, w: subject }));
        else if (key === "1") setElo(600);
        else if (key === "2") setElo(1100);
        else if (key === "3") setElo(1600);
        else if (key === "4") setElo(2000);
        else if (key === "enter" && !onButton) {
          event.preventDefault();
          startMatch();
        } else if (key === "escape") onClose?.();
        return;
      }

      if (screen === "summary") {
        if (key === "r") startMatch();
        else if (key === "escape") goToLobby();
        return;
      }

      if (phase === "question") {
        let index = ["1", "2", "3", "4"].indexOf(key);
        if (index < 0) index = ["a", "b", "c", "d"].indexOf(key);
        if (index >= 0) {
          event.preventDefault();
          answer(index);
        }
      } else if (phase === "resolving") {
        const wrong = question !== null && picked !== null && picked !== question.correctIndex;
        if (wrong && (key === "enter" || key === " " || key === "escape")) {
          event.preventDefault();
          dismissWrongAnswer();
        }
      } else if (phase === "promotion") {
        const choice = PROMOTION_CHOICES.find((piece) => piece === key);
        const numbered = PROMOTION_CHOICES[Number(key) - 1];
        if (choice) pickPromotion(choice);
        else if (numbered) pickPromotion(numbered);
        else if (key === "escape") cancelPromotion();
      } else if (key === "escape") {
        setSelected(null);
      } else if (key === "m") {
        toggleMuted();
      } else if (key === "f") {
        setOrientation((current) => (current === "w" ? "b" : "w"));
      }
    };
  });

  useEffect(() => {
    const listener = (event: KeyboardEvent) => keyHandlerRef.current(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  /* ---------------- derived view data ---------------- */

  const balance = materialBalance(position);
  const bottomColor = orientation;
  const topColor: Color = orientation === "w" ? "b" : "w";

  const renderPlayerBar = (color: Color) => {
    const isBot = mode === "bot" && color === "b";
    return (
      <PlayerBar
        name={
          mode === "friend"
            ? color === "w"
              ? whiteName
              : blackName
            : isBot
              ? "Mobic Bot"
              : "You"
        }
        detail={isBot ? `${eloLabel(elo)} · ${difficulty.tier}` : mode === "friend" ? subjects[color] : subjects.w}
        color={color}
        lives={isBot ? null : lives[color]}
        captured={captured[color]}
        advantage={color === "w" ? Math.max(0, balance) : Math.max(0, -balance)}
        active={turn === color && phase !== "over"}
      />
    );
  };

  const moveRows: Array<{ number: number; white: string; black: string }> = [];
  {
    const parts = startFen.split(" ");
    let number = Number(parts[5]) || 1;
    let index = 0;
    if (parts[1] === "b" && history.length > 0) {
      moveRows.push({ number, white: "…", black: history[0] });
      number += 1;
      index = 1;
    }
    for (; index < history.length; index += 2) {
      moveRows.push({ number, white: history[index], black: history[index + 1] ?? "" });
      number += 1;
    }
  }

  const accuracyFor = (color: Color): string =>
    stats[color].attempted > 0 ? `${Math.round((stats[color].correct / stats[color].attempted) * 100)}%` : "—";

  const outcomeColor =
    !outcome || outcome.winner === null
      ? C.muted
      : mode === "bot" && outcome.winner === "b"
        ? C.negative
        : C.positive;

  const summaryStats =
    mode === "bot"
      ? [
          { label: "Opponent", value: eloLabel(elo), note: difficulty.tier },
          { label: "Half-moves", value: String(history.length), note: "Both sides" },
          { label: "Accuracy", value: accuracyFor("w"), note: `${stats.w.correct} of ${stats.w.attempted} correct` },
          { label: "Lives left", value: `${lives.w}/${MAX_LIVES}`, note: subjects.w },
        ]
      : [
          { label: "White accuracy", value: accuracyFor("w"), note: `${stats.w.correct} of ${stats.w.attempted} correct` },
          { label: "Black accuracy", value: accuracyFor("b"), note: `${stats.b.correct} of ${stats.b.attempted} correct` },
          { label: "Half-moves", value: String(history.length), note: "Both sides" },
          { label: "Lives left", value: `${lives.w} · ${lives.b}`, note: "White · Black" },
        ];

  const soundButton = (
    <button type="button" className="mc-btn" onClick={toggleMuted} aria-pressed={muted} style={buttonStyle}>
      {muted ? "Sound off" : "Sound on"}
    </button>
  );

  const topBarStyle: CSSProperties = {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    padding: "10px 16px",
    background: C.panel,
    borderBottom: HAIRLINE,
  };

  const boardSubject = subjectFromGameWord(subjects[screen === "arena" && mode === "friend" ? turn : "w"]) ?? initialSubject ?? "aqa-biology";
  const friendBoard = screen === "arena" && mode === "friend";
  const canCopyLink = playerName.length >= MIN_NAME_LENGTH && joinInvite === null;

  if (friends !== null) return (
    <div className="mc-root game-stage h-full overflow-y-auto bg-[color:var(--m-canvas)] text-[color:var(--m-text)]" style={gameStyle(boardSubject)}>
      <style>{GLOBAL_CSS}</style>
      <GameArt subject={boardSubject} />
      <FriendMatch invite={friends} theme={boardTheme} play={play}
        back={() => {

          setFriends(null);
          goToLobby();
        }}
        revise={() => { navigate("/chess?mode=revision-setup&white=" + encodeURIComponent(subjects.w)); setFriends(null); openFriendModal(); }} />
    </div>
  );

  /* ---------------- render ---------------- */

  return (
    <div
      ref={rootRef}
      className="mc-root game-stage"
      style={{
        ...gameStyle(boardSubject),
        position: "relative",
        width: "100%",
        height: "100%",
        minWidth: 0,
        overflowY: "auto",
        overflowX: "hidden",
        background: C.bg,
        color: C.text,
        textAlign: "left",
      }}
    >
      <style dangerouslySetInnerHTML={{ __html: GLOBAL_CSS }} />

      <GameArt subject={boardSubject} />
      <header style={topBarStyle}>
        {screen === "arena" ? (
          <button type="button" className="mc-btn" onClick={leaveArena} style={buttonStyle}>
            {confirming === "back" ? "Abandon match?" : "Back"}
          </button>
        ) : (
          <button type="button" className="mc-btn" onClick={() => onClose?.()} style={buttonStyle}>
            Back to Mobic AI
          </button>
        )}
        <ModeSwitch mode={mode} onChange={changeMode} />
        <More />
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
          {friendBoard && (
            <>
              <span role="status" aria-live="polite" style={{ display: "inline-flex" }}>
                {share.copied && <span style={copiedPillStyle}>Position copied</span>}
              </span>
              <button
                type="button"
                className="mc-btn"
                onClick={() => void copyChallenge()}
                disabled={!canCopyLink}
                style={{ ...buttonStyle, borderColor: C.borderStrong }}
              >
                Copy position
              </button>
            </>
          )}
          {soundButton}
          {screen === "arena" && (
            <button
              type="button"
              className="mc-btn"
              onClick={resign}
              disabled={phase === "over"}
              style={{ ...buttonStyle, color: C.negative }}
            >
              {confirming === "resign" ? "Confirm resign?" : "Resign"}
            </button>
          )}
        </div>
      </header>

      {screen === "lobby" && (
        <main style={{ maxWidth: 900, margin: "0 auto", padding: "28px 16px 40px", animation: "mcFade 0.2s ease-out" }}>
          <div style={{ marginBottom: 24 }}>
            <h1 style={{ margin: 0, fontSize: "clamp(22px, 4vw, 28px)", fontWeight: 700, letterSpacing: "-0.01em" }}>
              Chess Revision
            </h1>
            <p style={{ margin: "6px 0 0", color: C.muted, fontSize: 14, lineHeight: 1.55 }}>
              {mode === "bot"
                ? "Answer an A-Level question correctly to play each move."
                : "Two players. White and Black each answer a question to play their move."}
            </p>
          </div>

          <SubjectPicker
            title={mode === "bot" ? "Subject" : "White's subject"}
            value={subjects.w}
            poolSizes={poolSizes}
            onChange={(subject) => setSubjects((current) => ({ ...current, w: subject }))}
          />
          {mode === "friend" && (
            <SubjectPicker
              title="Black's subject"
              value={subjects.b}
              poolSizes={poolSizes}
              onChange={(subject) => setSubjects((current) => ({ ...current, b: subject }))}
            />
          )}

          {mode === "bot" ? (
            <EloSlider elo={elo} onChange={setElo} />
          ) : (
            <section style={{ ...cardStyle, marginBottom: 24 }}>
              <label style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 14, cursor: "pointer" }}>
                <input type="checkbox" checked={autoFlip} onChange={toggleAutoFlip} />
                Flip the board to face the player whose turn it is
              </label>
            </section>
          )}

          <section style={{ marginBottom: 24 }}>
            <h2 style={sectionTitleStyle}>Board colour</h2>
            <div style={{ display: "flex", gap: 8 }}>
              {(["green", "slate"] as const).map((name) => (
                <button
                  key={name}
                  type="button"
                  className="mc-btn"
                  aria-pressed={boardTheme === name}
                  onClick={() => setBoardTheme(name)}
                  style={{
                    ...buttonStyle,
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 8,
                    borderColor: boardTheme === name ? C.borderStrong : C.border,
                  }}
                >
                  <span style={{ width: 14, height: 14, borderRadius: 3, background: BOARD_THEMES[name].dark }} />
                  {name === "green" ? "Tournament green" : "Slate blue"}
                </button>
              ))}
            </div>
          </section>

          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
            <span style={{ fontSize: 13, color: C.muted }}>
              Untimed · {MAX_LIVES} lives{mode === "friend" ? " per player" : ""}. Each wrong answer costs one.
            </span>
            <button type="button" className="mc-btn" onClick={() => startMatch()} style={primaryButtonStyle}>
              Start match
            </button>
          </div>
        </main>
      )}

      {screen === "arena" && (
        <main className="mc-arena" style={{ padding: "8px 12px 32px" }}>
          <section className="mc-board-column">
            {mode === "friend" && (
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                  margin: "6px 0",
                  padding: "10px 12px",
                  background: C.raised,
                  border: `1px solid ${C.borderStrong}`,
                  borderRadius: 10,
                }}
              >
                <div style={{ display: "flex", flexDirection: "column", gap: 6, minWidth: 0, flex: "1 1 180px" }}>
                  <span
                    style={{
                      alignSelf: "flex-start",
                      padding: "3px 9px",
                      borderRadius: 999,
                      border: `1px solid ${C.positive}`,
                      background: "var(--m-good-bg)",
                      color: C.positive,
                      fontSize: 11,
                      fontWeight: 700,
                      letterSpacing: "0.04em",
                      whiteSpace: "nowrap",
                    }}
                  >
                    Revision · Shared device
                  </span>
                  <span style={{ fontSize: 15, fontWeight: 700, lineHeight: 1.35, overflowWrap: "anywhere" }}>
                    {whiteName} <span style={{ color: C.faint, fontWeight: 600 }}>vs</span> {blackName}
                  </span>
                </div>
                <button
                  type="button"
                  className="mc-btn"
                  onClick={() => void copyChallenge()}
                  disabled={!canCopyLink}
                  style={{
                    ...buttonStyle,
                    borderColor: share.copied ? C.positive : C.borderStrong,
                    color: share.copied ? C.positive : C.text,
                  }}
                >
                  {share.copied ? "Link copied" : "Copy position"}
                </button>
              </div>
            )}
            {renderPlayerBar(topColor)}
            <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)" }}>
              <div style={{ gridArea: "1 / 1", alignSelf: "start", minWidth: 0 }}>
                <Board
                  position={position}
                  orientation={orientation}
                  theme={boardTheme}
                  selected={selected}
                  targets={targets}
                  lastMove={lastMove}
                  pending={pending}
                  interactive={phase === "ready" && !modalOpen}
                  onSelect={setSelected}
                  onMove={attemptMove}
                />
              </div>
              {phase === "promotion" && <PromotionPicker color={turn} onPick={pickPromotion} onCancel={cancelPromotion} />}
              {(phase === "question" || phase === "resolving") && question && pending && (
                <QuestionCard
                  key={`${question.id}-${pending.id}`}
                  question={question}
                  moveLabel={`${pending.from} to ${pending.to}`}
                  playerLabel={mode === "friend" ? (turn === "w" ? whiteName : blackName) : "Your move"}
                  picked={picked}
                  onAnswer={answer}
                  onContinue={dismissWrongAnswer}
                />
              )}
            </div>
            {renderPlayerBar(bottomColor)}
          </section>

          <aside style={{ flex: "1 1 260px", maxWidth: 340, minWidth: 0, display: "flex", flexDirection: "column", gap: 10, paddingTop: 6 }}>
            <div role="status" style={{ ...cardStyle, padding: "12px 14px", fontSize: 13, lineHeight: 1.5 }}>
              {notice}
            </div>

            <div style={{ ...cardStyle, padding: 12 }}>
              <h2 style={sectionTitleStyle}>Moves</h2>
              {moveRows.length === 0 ? (
                <div style={{ fontSize: 13, color: C.faint }}>No moves yet.</div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column-reverse", maxHeight: 190, overflowY: "auto" }}>
                  <div>
                    {moveRows.map((row) => (
                      <div
                        key={row.number}
                        style={{
                          display: "grid",
                          gridTemplateColumns: "38px 1fr 1fr",
                          padding: "4px 0",
                          borderBottom: HAIRLINE,
                          fontFamily: MONO,
                          fontSize: 12,
                        }}
                      >
                        <span style={{ color: C.faint }}>{row.number}.</span>
                        <span>{row.white}</span>
                        <span>{row.black}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              <button
                type="button"
                className="mc-btn"
                onClick={() => setOrientation((current) => (current === "w" ? "b" : "w"))}
                style={buttonStyle}
              >
                Flip board
              </button>
              {mode === "friend" && (
                <button type="button" className="mc-btn" aria-pressed={autoFlip} onClick={toggleAutoFlip} style={buttonStyle}>
                  {autoFlip ? "Auto-flip on" : "View locked"}
                </button>
              )}
            </div>
            {share.link && (
              <label style={{ fontSize: 12, color: C.muted }}>
                Copy this link manually:
                <input
                  readOnly
                  value={share.link}
                  onFocus={(event) => event.currentTarget.select()}
                  style={{ ...buttonStyle, width: "100%", marginTop: 6, cursor: "text", fontFamily: MONO, fontSize: 11 }}
                />
              </label>
            )}

            {(activeSubject === "Mathematics" || activeSubject === "Further Maths" || activeSubject === "Physics") && (
              <Calculator keyboardEnabled={(phase === "ready" || phase === "waiting") && !modalOpen} />
            )}
          </aside>
        </main>
      )}

      {screen === "summary" && outcome && (
        <main style={{ maxWidth: 760, margin: "0 auto", padding: "24px 16px 48px", animation: "mcFade 0.2s ease-out" }}>
          <div style={{ ...cardStyle, textAlign: "center", padding: 24 }}>
            <h1 style={{ margin: 0, fontSize: "clamp(22px, 5vw, 28px)", fontWeight: 700, color: outcomeColor }}>
              {outcome.title}
            </h1>
            <p style={{ margin: "8px 0 0", color: C.muted, fontSize: 14 }}>{outcome.detail}</p>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10, marginTop: 10 }}>
            {summaryStats.map((stat) => (
              <div key={stat.label} style={{ ...cardStyle, padding: 14 }}>
                <div style={{ ...sectionTitleStyle, marginBottom: 6 }}>{stat.label}</div>
                <div style={{ fontSize: 22, fontWeight: 700, fontFamily: MONO }}>{stat.value}</div>
                <div style={{ fontSize: 12, color: C.faint, marginTop: 4 }}>{stat.note}</div>
              </div>
            ))}
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 10, marginTop: 18 }}>
            <button type="button" className="mc-btn" onClick={() => startMatch()} style={primaryButtonStyle}>
              Play again
            </button>
            <button type="button" className="mc-btn" onClick={goToLobby} style={{ ...buttonStyle, padding: "12px 18px" }}>
              Match settings
            </button>
            <button type="button" className="mc-btn" onClick={() => onClose?.()} style={{ ...buttonStyle, padding: "12px 18px" }}>
              Back to Mobic AI
            </button>
          </div>

          <section style={{ marginTop: 28 }}>
            <h2 style={sectionTitleStyle}>Missed questions ({missed.length})</h2>
            {missed.length === 0 && (
              <div style={{ ...cardStyle, textAlign: "center", color: C.muted, fontSize: 14 }}>
                {totalAttempted > 0 ? "No missed questions." : "No questions were answered in this match."}
              </div>
            )}
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {missed.map((record, i) => {
                const reply = aiReplies[record.key];
                return (
                  <article key={record.key} style={cardStyle}>
                    <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 8, marginBottom: 10 }}>
                      <span style={{ ...tagStyle, color: SUBJECT_THEME[record.subject].accent }}>
                        {i + 1}. {record.subject} · {record.topic}
                      </span>
                      <span style={{ ...tagStyle, fontFamily: MONO }}>
                        {mode === "friend" ? `${record.player === "w" ? whiteName : blackName} · ` : ""}Blocked: {record.moveLabel}
                      </span>
                    </div>
                    <div style={{ fontSize: 15, fontWeight: 600, lineHeight: 1.55, marginBottom: 12 }}>
                      <MathText text={record.question} />
                    </div>
                    <div style={{ padding: "8px 12px", borderLeft: `2px solid ${C.negative}`, marginBottom: 8, lineHeight: 1.5, fontSize: 14 }}>
                      <div style={{ fontSize: 11, fontWeight: 700, color: C.negative, marginBottom: 2 }}>
                        Your answer · {LETTERS[record.pickedIndex]}
                      </div>
                      <MathText text={record.options[record.pickedIndex]} />
                    </div>
                    <div style={{ padding: "8px 12px", borderLeft: `2px solid ${C.positive}`, marginBottom: 12, lineHeight: 1.5, fontSize: 14 }}>
                      <div style={{ fontSize: 11, fontWeight: 700, color: C.positive, marginBottom: 2 }}>
                        Correct answer · {LETTERS[record.correctIndex]}
                      </div>
                      <MathText text={record.options[record.correctIndex]} />
                    </div>
                    <button
                      type="button"
                      className="mc-btn"
                      disabled={reply?.status === "loading"}
                      onClick={() => void askAI(record)}
                      style={buttonStyle}
                    >
                      {reply?.status === "loading" ? "Loading explanation" : "Ask AI why"}
                    </button>
                    {reply && reply.text && (
                      <div
                        aria-live="polite"
                        style={{
                          marginTop: 12,
                          paddingTop: 12,
                          borderTop: HAIRLINE,
                          fontSize: 14,
                          lineHeight: 1.65,
                          color: reply.status === "error" ? C.negative : C.muted,
                        }}
                      >
                        <MathText text={reply.text} />
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
        </main>
      )}

      {nameModal && (
        <NameModal
          eyebrow="Play with a Friend"
          title="Revision match"
          subtitle="Take turns on this device. Your nickname appears in any position link you copy. Position links open a separate board."
          label="Player Username"
          placeholder="Enter your username"
          value={nameDraft}
          submitLabel="Enter Friend Board"
          onChange={setNameDraft}
          onSubmit={confirmHostName}
          onCancel={() => setNameModal(false)}
        >
          <div style={{ marginBottom: 16 }}>
            <div style={{ ...sectionTitleStyle, marginBottom: 8 }}>Match subject</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {SUBJECTS.map((item) => {
                const active = item === modalSubject;
                return (
                  <button
                    key={item}
                    type="button"
                    className="mc-btn"
                    aria-pressed={active}
                    onClick={() => {setModalSubject(item); updateQuery({white:item},true);}}
                    style={{
                      ...buttonStyle,
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 7,
                      borderColor: active ? C.borderStrong : C.border,
                      background: active ? C.raised : C.matte,
                    }}
                  >
                    <span style={{ width: 7, height: 7, borderRadius: 2, background: SUBJECT_THEME[item].accent }} />
                    {item}
                  </button>
                );
              })}
            </div>
          </div>
        </NameModal>
      )}

      {joinInvite && (
        <NameModal
          eyebrow="Friend challenge"
          title={`You are playing ${joinInvite.host}`}
          subtitle="Enter a username to accept this challenge. The board unlocks once you accept."
          label="Enter your username to accept challenge"
          placeholder="Enter your username to accept challenge"
          value={nameDraft}
          submitLabel="Accept Challenge"
          onChange={setNameDraft}
          onSubmit={acceptChallenge}
        />
      )}
    </div>
  );
}
