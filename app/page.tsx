"use client";
import More from "@/components/site/More";
import { readRound, saveRound } from "@/lib/roundStorage";

import { usePathname, useSearchParams } from "next/navigation";
import { courseId, navigate, pageUrl, parseRoute, updateQuery, type Params, type View } from "@/lib/routes";
import Leaderboard from "@/components/games/Leaderboard";
import {
  Suspense,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type CSSProperties,
  type DragEvent,
  type ReactNode,
} from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkMath from "remark-math";
import remarkGfm from "remark-gfm";
import { needsSupport, supportMessage } from "@/lib/studentSupport";
import PaperAnswer from "@/components/PaperAnswer";
import { compressImage, MAX_IMAGES } from "@/lib/photos";
import ExamDiagram from "@/components/ExamDiagram";
import { Overview } from "@/components/site/PublicPage";
import ChatHistory from "@/components/ChatHistory";
import InstallApp, { OfflineNotice } from "@/components/InstallApp";
import rehypeKatex from "rehype-katex";
import "katex/contrib/mhchem";
import { SUBJECT_LABEL, type ChatMessage, type Subject } from "@/types/mobic";
import type { ExamQuestion } from "@/types/exam";
import { fixTex, katexOpts } from "@/lib/tex";
import { recordEvidence } from "@/lib/evidence";
import { loadQuestions, type PaperQuestion } from "@/lib/content";
import { SUBJECT_LIST, examTitle, gradeFor, starterPrompts } from "@/lib/subjects";
import BlitzGame from "@/components/BlitzGame";
import GamesHub from "@/components/GamesHub";
import GameHost from "@/components/games/GameHost";
import ProgressView from "@/components/progress/ProgressView";
import NotesView from "@/components/progress/NotesView";
import PracticeView, { type PracticeLaunch } from "@/components/practice/PracticeView";
import TopicPage from "@/components/progress/TopicPage";
import { allTopics as allTopicsOf, getTopic } from "@/lib/topics";
import { computeStrengths, rank, why as whyTopic } from "@/lib/strengths";
import { readEvidence, readRatings } from "@/lib/evidence";
import Footer from "@/components/site/Footer";
import StyledHome from "@/components/home/StyledHome";
import HomeHelp from "@/components/home/HomeHelp";
import { useSummaries } from "@/components/home/useSummaries";
import { isContentGame } from "@/lib/games";
import ChessRevisionGame from "@/components/ChessRevisionGame";
import VideoWalkthrough from "@/components/VideoWalkthrough";
import NameWelcomeModal from "@/components/NameWelcomeModal";
import Onboarding, { MAX_NAME_LENGTH, NAME_KEY, type OnboardingOption } from "@/components/Onboarding";
import FlashcardsGame from "@/components/FlashcardsGame";
import RequiredPracticals from "@/components/RequiredPracticals";
import AppearanceSettings from "@/components/AppearanceSettings";
import ListenButton from "@/components/ListenButton";
import PaperTimer from "@/components/PaperTimer";
import CoursesModal, { type CourseOption } from "@/components/CoursesModal";
import { readCourses, seedFromHistory, writeCourses, yearLabel, type Course } from "@/lib/courses";
import { AppearanceContext, useAppearance } from "@/lib/appearanceContext";
import {
  TEXT_ZOOM,
  DEFAULT_APPEARANCE,
  SETTINGS_KEY,
  applyToDocument,
  buildVars,
  loadAppearance,
  resolveTheme,
  saveAppearance,
  systemPrefs,
  type Appearance,
  type ResolvedTheme,
} from "@/lib/appearance";


type Year = 12 | 13;

type ChemPaper = "Paper 1" | "Paper 2" | "Paper 3";
type UIMsg = ChatMessage & { images?: string[]; hadImage?: boolean; marks?: number };
type ReplyData = NonNullable<ChatMessage["data"]>;
type SavedChat = {
  id: string;
  title: string;
  subject: Subject;
  messages: UIMsg[];
  createdAt: number;
  updatedAt: number;
};
/** One saved practice paper in the grade tracker. */
type PaperRecord = {
  id: string;
  subject: Subject;
  topic: string;
  year: Year;
  score: number;
  totalMarks: number;
  percentage: number;
  grade: string;
  dateISO: string;
};

/** The three written papers of AQA A-Level Chemistry (7405). */
const CHEM_PAPERS: ChemPaper[] = ["Paper 1", "Paper 2", "Paper 3"];

/** Colour of each grade pill (used in the sidebar, the history modal and the save bar). */
const GRADE_STYLE: Record<string, string> = {
  "A*": "bg-emerald-500/25 text-emerald-300 border-emerald-400/70",
  A: "bg-green-400/15 text-green-300 border-green-400/40",
  B: "bg-yellow-400/15 text-yellow-300 border-yellow-400/45",
  C: "bg-orange-500/20 text-orange-300 border-orange-400/45",
  D: "bg-rose-500/20 text-rose-300 border-rose-400/45",
  E: "bg-red-700/35 text-red-200 border-red-600/60",
  U: "bg-red-950/90 text-red-300 border-red-800/80",
};

const PROMPTS_SHOWN = 4;
/** Random sample (Fisher-Yates), avoiding the prompts currently on screen. Client-side only. */
const samplePrompts = (bank: string[], avoid: string[]): string[] => {
  const pool = bank.filter((p) => !avoid.includes(p));
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, PROMPTS_SHOWN);
};
const IMAGE_ONLY_PROMPT = "Here is my image. Answer the question in it, or mark my work if it shows my own attempt.";
const CHATS_KEY = "mobic.chats.v1";
const PAPERS_KEY = "mobic_paper_history_v1";

/**
 * Server errors in words a student can act on. `retry` is false where pressing "Try again" cannot help
 * (the tutor is not set up on this server, or the request itself was refused).
 */
function friendlyChatError(code: string | undefined, message: string | undefined): { text: string; retry: boolean } {
  const m = message ?? "";
  if (code === "RATE_LIMITED") return { text: m || "Lots of questions at once. Take a short break, then try again.", retry: true };
  if (code === "BAD_RESPONSE") return { text: "The tutor's reply came back garbled. Try again.", retry: true };
  if (code === "SERVER_ERROR" && /api[_ ]?key|missing/i.test(m))
    return { text: "The tutor isn't available right now. Your question is saved in Recent chats, so you can ask again later.", retry: false };
  if (code === "SERVER_ERROR") return { text: "The tutor couldn't answer just now. Try again in a moment.", retry: true };
  if (/too long/i.test(m)) return { text: "That question is too long. Keep it under 2,500 characters.", retry: false };
  if (code === "BAD_REQUEST") return { text: "That message couldn't be sent. Start a new chat and try again.", retry: false };
  return { text: "The tutor couldn't answer just now. Try again in a moment.", retry: true };
}
const MAX_CHATS = 50;
const MAX_PAPERS = 500;
/** Everything per-subject comes from content/subjects.json via lib/subjects.ts. */
const SUBJECTS: { id: Subject; label: string }[] = SUBJECT_LIST.map((s) => ({ id: s.id, label: s.name }));
/** The names Flashcards uses for each course. */
const FLASHCARD_SUBJECT: Record<Subject, "Biology" | "Chemistry" | "Mathematics" | "Physics" | "Further Maths" | "Computer Science" | "Economics"> = {
  "aqa-biology": "Biology", "aqa-chemistry": "Chemistry", "edexcel-maths": "Mathematics", "aqa-physics": "Physics", "edexcel-further-maths": "Further Maths", "ocr-computer-science": "Computer Science", "aqa-economics": "Economics",
};
const SUBJECT_CARDS: { id: Subject; name: string; code: string }[] = SUBJECT_LIST.map((s) => ({ id: s.id, name: s.name, code: s.code }));
const SUBJECT_THEME = Object.fromEntries(SUBJECT_LIST.map((s) => [s.id, { ring: s.colour }])) as Record<Subject, { ring: string }>;

type Contact = { label: string; value: string; href: string; external?: boolean };

/** Public contact details shown in Settings. Delete a line to stop showing it. */
const CONTACTS: Contact[] = [
  { label: "Email", value: "omarhawamda009@gmail.com", href: "mailto:omarhawamda009@gmail.com" },
  { label: "LinkedIn", value: "linkedin.com/in/omarhawamda", href: "https://www.linkedin.com/in/omarhawamda/", external: true },
];

/** Keeps Markdown, code and KaTeX readable in both themes, keeps the exam sheet dark-on-white, and sets up printing. */
const THEME_CSS = `
[data-mobic] .md :is(p, li, strong, em, del, blockquote, th, td, a, .katex) { color: var(--m-text) !important; }
[data-mobic] .md :is(h4, h5, h6) { color: var(--m-heading) !important; }
[data-mobic] .md li::marker { color: var(--m-muted); }
[data-mobic] .md a { text-decoration: underline; }
[data-mobic] .md blockquote { border-left: 3px solid var(--m-border-strong); padding-left: 14px; }
[data-mobic] .md code { background: var(--m-code-bg) !important; color: var(--m-text) !important; border: 1px solid var(--m-divider); border-radius: 6px; padding: 0.1em 0.35em; font-size: 0.88em; }
[data-mobic] .md pre { background: var(--m-code-bg) !important; border: 1px solid var(--m-divider); border-radius: 12px; padding: 14px 16px; overflow-x: auto; }
[data-mobic] .md pre code { background: transparent !important; border: 0; padding: 0; }
  [data-mobic] .md pre { white-space: pre-wrap; overflow-wrap: anywhere; }
  [data-mobic] .md .md-table { overflow-x: auto; border: 1px solid var(--m-border); border-radius: 12px; }
  [data-mobic] .md .md-table table { width: 100%; border-collapse: collapse; font-size: 0.92em; line-height: 1.5; }
  [data-mobic] .md .md-table :is(th, td) { padding: 8px 12px; text-align: left; vertical-align: top; min-width: 3.5em; overflow-wrap: normal; word-break: normal; border-top: 1px solid var(--m-border); }
  [data-mobic] .md .md-table tr:first-child :is(th, td) { border-top: 0; }
  [data-mobic] .md .md-table th { background: var(--m-track); font-weight: 600; color: var(--m-heading) !important; }
  [data-mobic] .md .md-table :is(th, td) + :is(th, td) { border-left: 1px solid var(--m-border); }
  [data-mobic] .md :is(ul, ol).contains-task-list { list-style: none; padding-left: 0; }
  [data-mobic] .md li.task-list-item input { margin-right: 0.5em; }
[data-mobic] .md .katex-display { overflow-x: auto; overflow-y: hidden; padding: 2px 0; }
[data-mobic] .paper, [data-mobic] .paper .font-sans { font-family: Arial, Helvetica, sans-serif; }
[data-mobic] .paper .md :is(p, li, strong, em, del, blockquote, th, td, a, h4, .katex) { color: #0a0a0a !important; }
[data-mobic] .paper .md strong { font-weight: 700; }
[data-mobic] .paper .md li::marker { color: #0a0a0a; }
[data-mobic] .paper .md code { background: #f5f5f5 !important; color: #0a0a0a !important; border: 1px solid #e5e5e5; }
[data-mobic] .paper .md table { border-collapse: collapse; }
[data-mobic] .paper .md :is(th, td) { border: 1px solid #a3a3a3; padding: 2px 8px; }
[data-theme="light"] .m-grade { background-color: #111114 !important; }
@media print {
  html, body { background: #fff !important; }
  [data-mobic] { display: block !important; height: auto !important; }
  [data-mobic] main, [data-mobic] .m-scroll { display: block !important; height: auto !important; overflow: visible !important; padding: 0 !important; }
  [data-mobic] .paper { border: 0 !important; box-shadow: none !important; max-width: none !important; padding: 0 !important; }
  [data-mobic] .m-q { break-inside: avoid; }
}
`;



const copyText = async (text: string): Promise<boolean> => {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {}
  // fallback for browsers that block the Clipboard API
  try {
    const box = document.createElement("textarea");
    box.value = text;
    box.style.position = "fixed";
    box.style.opacity = "0";
    document.body.appendChild(box);
    box.select();
    const ok = document.execCommand("copy");
    box.remove();
    return ok;
  } catch {
    return false;
  }
};
const uid = () => crypto.randomUUID();
const toInline = (u: string) => {
  const m = /^data:(.+?);base64,(.*)$/.exec(u);
  return m ? { mimeType: m[1], data: m[2] } : null;
};
const titleFrom = (msgs: UIMsg[]) => {
  const t = (msgs.find((m) => m.role === "user")?.content ?? "New chat").replace(/\s+/g, " ").trim();
  return t.length > 60 ? t.slice(0, 57) + "..." : t || "New chat";
};
const stripImages = (msgs: UIMsg[]): UIMsg[] => msgs.map((m) => (m.images ? { ...m, images: undefined, hadImage: m.hadImage || m.images.length > 0 } : m));
// Keep retired courses on the device, separate from the active course's history.
function saveHistory(key: string, current: unknown[]) {
  const previous = JSON.parse(localStorage.getItem(key) ?? "[]");
  const retired = Array.isArray(previous)
    ? previous.filter(x => typeof x?.subject === "string" && x.subject.endsWith("-economics") && x.subject !== "aqa-economics")
    : [];
  localStorage.setItem(key, JSON.stringify([...current, ...retired]));
}

const persistChats = (list: SavedChat[]) => {
  for (const n of [MAX_CHATS, 20, 8, 3]) {
    try {
      saveHistory(CHATS_KEY, list.slice(0, n));
      return;
    } catch {}
  }
};



/* ---------- Exam papers: data helpers ---------- */

type NPart = { label: string; text: string; marks: number };
type NQ = {
  key: string;
  id: string;
  topic: string;
  year: number;
  marks: number;
  stem: string;
  optIn?: boolean;
  parts: NPart[];
  model: string;
  ms: string[];
  diagram: string;
  /** AQA 7405 papers this question can appear on (Chemistry only). */
  papers?: ChemPaper[];
};
type PaperMeta = { subject: Subject; year: Year; topics: string[]; paper: ChemPaper | null; total: number };

const asText = (v: unknown): string =>
  typeof v === "string" ? v : Array.isArray(v) ? v.map(String).join("\n\n") : v == null ? "" : String(v);
const asLines = (v: unknown): string[] =>
  Array.isArray(v) ? v.map(String).filter(Boolean) : typeof v === "string" ? v.split(/\n+/).filter(Boolean) : [];
const asNum = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const asPapers = (v: unknown): ChemPaper[] | undefined =>
  Array.isArray(v) ? v.filter((x): x is ChemPaper => CHEM_PAPERS.includes(x as ChemPaper)) : undefined;

/** Reads a bank question into one flat shape. Tolerant of optional fields (parts, totalMarks, ...). */
const toNQ = (q: ExamQuestion, i: number): NQ => {
  const r = q as unknown as Record<string, unknown>;
  const rawParts = r.parts ?? r.subParts ?? r.subparts;
  const parts: NPart[] = Array.isArray(rawParts)
    ? rawParts.map((p, j) => {
        const o = (p ?? {}) as Record<string, unknown>;
        const raw = asText(o.label ?? o.part ?? o.id).trim() || String.fromCharCode(97 + j);
        return {
          label: raw.replace(/^\(?([^)]*)\)?$/, "($1)"),
          text: asText(o.question ?? o.text ?? o.stem ?? o.prompt),
          marks: asNum(o.marks),
        };
      })
    : [];
  const y = asNum(r.year);
  const bankId = asText(r.id);
  return {
    key: `${bankId || "q"}-${i}`,
    id: bankId || `q-${i}`,
    topic: asText(r.topic).trim(),
    year: y === 1 ? 12 : y === 2 ? 13 : y || 12,
    marks: asNum(r.marks ?? r.totalMarks) || parts.reduce((s, p) => s + p.marks, 0),
    stem: asText(r.question ?? r.stem ?? r.text ?? r.prompt),
    parts,
    model: asText(r.modelAnswer),
    ms: asLines(r.markScheme),
    diagram: asText(r.diagram).trim(),
    optIn: q.optIn,
    papers: asPapers(r.papers),
  };
};

/** Questions and the specification both have a first eligible year. */
const inYear = (subject: Subject, year: Year, q: NQ) =>
  q.year <= year && allTopicsOf(subject).some(t => t.name === q.topic && t.year <= year);

const shuffled = <T,>(a: T[]): T[] => {
  const x = [...a];
  for (let i = x.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [x[i], x[j]] = [x[j], x[i]];
  }
  return x;
};

/** ~25% short (1-2 marks), ~50% medium (3-4), ~25% long (5+); tops up from what is left; sorted low to high marks. */
const buildPaper = (pool: NQ[], n: number, subject: Subject): NQ[] => {
  // Mix shorter responses with contextual analysis and evaluation, or extended
  // calculations and practical methods. Never widen the student's topic pool.
  const bands = subject === "aqa-economics" ? [2,4,9,25,2,4,15,25] :
    subject === "aqa-physics" ? [2,3,4,6,3,4,5,7] : null;
  if (bands && n === 1) return shuffled(pool).slice(0, 1);
  if (bands) {
    const available = shuffled(pool);
    const out: NQ[] = [];
    while (available.length && out.length < n) {
      const target = bands[out.length % bands.length];
      const index = available.findIndex(q => q.marks === target);
      out.push(...available.splice(index >= 0 ? index : 0, 1));
    }
    return out.sort((a,b) => a.marks-b.marks);
  }
  const want = Math.min(n, pool.length);
  const short = shuffled(pool.filter((q) => q.marks <= 2));
  const medium = shuffled(pool.filter((q) => q.marks >= 3 && q.marks <= 4));
  const long = shuffled(pool.filter((q) => q.marks >= 5));
  const nS = Math.round(want * 0.25);
  const nL = Math.round(want * 0.25);
  const nM = want - nS - nL;
  const picked = [...short.splice(0, nS), ...medium.splice(0, nM), ...long.splice(0, nL)];
  if (picked.length < want) picked.push(...shuffled([...short, ...medium, ...long]).slice(0, want - picked.length));
  return picked.sort((a, b) => a.marks - b.marks);
};

/* ---------- Exam papers: layout helpers ---------- */

/** A trailing "[2 marks]" / "(Total 5 marks)" written inside the question text. */
const TEXT_MARKS =
  /(?:^|\s+)(\*\*)?[[(]\s*(?:total\s*:?\s*)?(\d{1,2})\s*marks?\s*[\])]\1\s*$/i;

/** Blank answer lines: only underscores or dot leaders, or an "Answer: ____" line. */
const BLANK_RUN = /(?:\\?_){3}|\.{5}|…{2}/;
const ONLY_BLANKS = /^(?:\\_|[_.…\s])+$/;
const ANSWER_LINE = /^\s*(?:final\s+)?answer\b[^_\n]*(?:\\?_){3}/i;
const LINE_NUMBER = /^\s*\d{1,2}[.):]?\s+/;
const TRAILING_BLANKS = /\s*(?:(?:\\?_){5,}|\.{5,}|…{2,})\s*$/;

const cleanText = (s: string): string =>
  fixTex(s)
    .split("\n")
    .flatMap((line) => {
      const tag = TEXT_MARKS.exec(line);
      const body = tag ? line.slice(0, tag.index) : line;
      const bare = body.replace(LINE_NUMBER, "");
      const blank = (BLANK_RUN.test(bare) && ONLY_BLANKS.test(bare)) || ANSWER_LINE.test(body);
      // drop the writing line, but keep any mark allocation printed on it
      if (blank) return tag ? [tag[0].trim()] : [];
      return [body.replace(TRAILING_BLANKS, "") + (tag ? tag[0] : "")];
    })
    .join("\n")
    .trim();

const splitMarks = (s: string): { text: string; marks: number } => {
  const m = TEXT_MARKS.exec(s);
  return m ? { text: s.slice(0, m.index).trim(), marks: Number(m[2]) } : { text: s, marks: 0 };
};

/** Removes the mark tags from the end of some text. In "[3 marks] [8 marks]" the second is the question total. */
const takeMarks = (s: string): { text: string; marks: number; total: number } => {
  const outer = splitMarks(s);
  const inner = splitMarks(outer.text);
  return inner.marks ? { text: inner.text, marks: inner.marks, total: outer.marks } : { ...outer, total: 0 };
};

/** Hides maths from the splitters. The length is unchanged, so positions still match the original. */
const maskMath = (s: string): string =>
  s.replace(/\$\$[\s\S]*?\$\$|\$[^$\n]*\$/g, (m) => "~".repeat(m.length));

const startsLine = (s: string, i: number): boolean => /(^|\n)[ \t]*$/.test(s.slice(0, i));

type Segment = { label: string; text: string };
type Hit = { start: number; end: number; reopen: string };

/** The text belonging to each label: from the end of that label to the start of the next one. */
const textAfter = (s: string, hits: Hit[], i: number): string =>
  (hits[i].reopen + s.slice(hits[i].end, hits[i + 1]?.start ?? s.length).trimStart()).trim();

/** Splits "(a) ... (b) ...", whether the labels start new lines or run inline. Labels must appear in order. */
const splitParts = (s: string): { stem: string; parts: Segment[] } => {
  const marker = /(^|\s)(\*\*)?\(([a-h])\)(\2)?(?=\s|\*|\(|$)/g;
  const masked = maskMath(s);
  const hits: Hit[] = [];
  let m: RegExpExecArray | null;
  while ((m = marker.exec(masked))) {
    const start = m.index + m[1].length;
    // "see part (b)" is a reference, not the start of a new part
    if (m[3] !== String.fromCharCode(97 + hits.length) || /\bparts?\s*$/i.test(masked.slice(0, start))) continue;
    hits.push({ start, end: m.index + m[0].length, reopen: m[2] && !m[4] ? "**" : "" });
  }
  // a lone "(a)" in the middle of a sentence is not a sub-part
  if (hits.length === 0 || (hits.length === 1 && !startsLine(s, hits[0].start))) return { stem: s.trim(), parts: [] };
  return {
    stem: s.slice(0, hits[0].start).trim(),
    parts: hits.map((_, i) => ({ label: `(${String.fromCharCode(97 + i)})`, text: textAfter(s, hits, i) })),
  };
};

const OPTION_LETTERS = ["A", "B", "C", "D"];

/** Splits multiple-choice options A-D, written inline as "A." or "A)", or one per line. */
const splitOptions = (s: string, marks: number): { stem: string; options: Segment[] } => {
  const masked = maskMath(s);
  for (const delim of ["\\.", "\\)", ""]) {
    // a bare letter only counts at the start of a line, so "A student..." is not split mid-sentence
    const before = delim ? "(^|\\s)" : "(^|\\n)[ \\t]*";
    const find = (letter: string, from: number): Hit | null => {
      const re = new RegExp(`${before}(\\*\\*)?${letter}${delim}(\\*\\*)?(?=\\s)`, "g");
      re.lastIndex = from;
      const m = re.exec(masked);
      return m ? { start: m.index + m[1].length, end: m.index + m[0].length, reopen: m[2] && !m[3] ? "**" : "" } : null;
    };
    const firsts: Hit[] = [];
    for (let hit = find("A", 0); hit; hit = find("A", hit.end)) firsts.push(hit);
    // try the last "A" first, so a mention of "A" in the introduction is skipped
    for (const first of firsts.reverse()) {
      const hits: Hit[] = [first];
      for (const letter of OPTION_LETTERS.slice(1)) {
        const next = find(letter, hits[hits.length - 1].end);
        if (!next) break;
        hits.push(next);
      }
      if (hits.length < OPTION_LETTERS.length) continue;
      // in longer written questions, inline letters are usually compound or point names
      const intro = s.slice(0, first.start);
      if (marks > 2 && !startsLine(s, first.start) && !/\b(?:which|tick|select|choose)\b/i.test(intro)) continue;
      return {
        stem: intro.trim(),
        options: hits.map((_, i) => ({ label: OPTION_LETTERS[i], text: textAfter(s, hits, i) })),
      };
    }
  }
  return { stem: s, options: [] };
};

type LPart = NPart & { options: Segment[] };
type Layout = { stem: string; options: Segment[]; parts: LPart[]; endMarks: number };

/** What the sheet prints for one question. "endMarks" is shown only when no sub-part carries its own marks. */
const layoutQuestion = (q: NQ): Layout => {
  let stem = cleanText(q.stem);
  let raw: NPart[] = q.parts;
  if (raw.length === 0) {
    const split = splitParts(stem);
    stem = split.stem;
    raw = split.parts.map((p) => ({ ...p, marks: 0 }));
  }
  let writtenTotal = 0;
  const parts: LPart[] = raw.map((p) => {
    const t = takeMarks(cleanText(p.text));
    writtenTotal = t.total || writtenTotal;
    const marks = p.marks || t.marks;
    const split = splitOptions(t.text, marks);
    return { label: p.label, text: split.stem, options: split.options, marks };
  });
  const intro = takeMarks(stem);
  const whole = q.marks || writtenTotal || intro.marks;

  if (parts.length > 1 && whole > 0) {
    const last = parts[parts.length - 1];
    const earlier = parts.slice(0, -1);
    // a tag equal to the question total is the total, not the final part's own marks
    if (last.marks === whole) last.marks = 0;
    if (last.marks === 0 && earlier.every((p) => p.marks > 0)) {
      last.marks = Math.max(0, whole - earlier.reduce((n, p) => n + p.marks, 0));
    }
  }

  const split = splitOptions(intro.text, whole);
  const hasPartMarks = parts.some((p) => p.marks > 0);
  return { stem: split.stem, options: split.options, parts, endMarks: hasPartMarks ? 0 : whole };
};

type MSRow = { part: string; guidance: string; marks: string };

/** A trailing "[1]", "(2 marks)" or "**[1 mark]**" on a marking point. */
const MS_MARKS =
  /(?:^|\s+)(\*\*)?(?:\[\s*(\d{1,2})(?:\s*marks?)?\s*\]|\(\s*(\d{1,2})(?:\s*marks?)?\s*\))\1\.?\s*$/i;
/** Edexcel-style codes (M1, A1, B1, dM1, A1ft) at the end or the start of a marking point. */
const MS_CODE_END = /\s+(\*\*)?[[(]((?:d?M|A|B)\d(?:ft)?)[\])]\1\.?\s*$/;
const MS_CODE_START = /^(?:\*\*((?:d?M|A|B)\d(?:ft)?)\s*:?\*\*\s*[:\-–—]?|((?:d?M|A|B)\d(?:ft)?)\s*[:\-–—])\s*/;

/** Turns the bank's marking points into table rows. A "(a)" prefix applies until the next prefix. */
const toMSRows = (points: string[]): MSRow[] => {
  const rows: MSRow[] = [];
  let part = "";
  for (const raw of points) {
    for (const line of cleanText(raw).split(/\n+/)) {
      let text = line.trim().replace(/^(?:[-•]|\*(?!\*))\s+/, "");
      const label = /^(\*\*)?(?:Part\s+)?\(([a-h])\)(?:\s*\((i{1,3}|iv|v)\))?(\s*:?\1)?\s*(?:[:\-–—](?=\s))?\s*/i.exec(text);
      if (label) {
        part = `(${label[2].toLowerCase()})${label[3] ? `(${label[3]})` : ""}`;
        text = (label[1] && !label[4] ? "**" : "") + text.slice(label[0].length);
      }
      let marks = "";
      const end = MS_MARKS.exec(text);
      const codeEnd = MS_CODE_END.exec(text);
      const codeStart = MS_CODE_START.exec(text);
      if (end) {
        marks = end[2] ?? end[3] ?? "";
        text = text.slice(0, end.index);
      } else if (codeEnd) {
        marks = codeEnd[2];
        text = text.slice(0, codeEnd.index);
      } else if (codeStart) {
        marks = codeStart[1] ?? codeStart[2] ?? "";
        text = text.slice(codeStart[0].length);
      }
      if (text.trim()) rows.push({ part, guidance: text.trim(), marks });
    }
  }
  return rows;
};

/* ---------- Exam papers: AI tutor helpers ---------- */

type TutorMsg = { role: "user" | "assistant"; content: string; hidden?: boolean };
type Tutor = { open: boolean; loading: boolean; error: string | null; msgs: TutorMsg[]; draft: string };
const EMPTY_TUTOR: Tutor = { open: false, loading: false, error: null, msgs: [], draft: "" };

/** The hidden first message: the full question, model answer and mark scheme. */
const buildExplainPrompt = (q: NQ, n: number, year: Year): string => {
  const question = [
    cleanText(q.stem),
    ...q.parts.map((p) => `${p.label} ${cleanText(p.text)}${p.marks ? ` [${p.marks} marks]` : ""}`),
  ]
    .filter(Boolean)
    .join("\n");
  return [
    `[Context: ${year === 12 ? "Year 12 (AS) student, keep to AS content." : "Year 13 student, full A-Level content allowed."}]`,
    `A student is reviewing exam Question ${n} (${q.marks} marks${q.topic ? `, topic ${q.topic}` : ""}) and wants it explained. Do NOT mark any answer. Walk through the solution step by step in clear English, explain why each mark in the mark scheme is awarded, and warn about the common exam traps students fall into on this question. Use LaTeX for any maths or chemical equations.`,
    `QUESTION:\n${question || "(question text unavailable)"}`,
    `MODEL ANSWER:\n${q.model || "(none supplied)"}`,
    `MARK SCHEME:\n${q.ms.join("\n") || "(none supplied)"}`,
  ].join("\n\n");
};

/** Turns a structured API reply into one Markdown string for the tutor drawer. */
const tutorText = (d: ReplyData): string => {
  const traps = Array.isArray(d.examinerTraps) ? d.examinerTraps : [];
  const text = [
    d.explanation,
    d.working ? `**Step-by-step working**\n\n${d.working}` : "",
    traps.length ? `**Examiner traps**\n\n${traps.map((t) => `- ${t}`).join("\n")}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
  return text || d.summary || "No explanation was returned. Please try again.";
};


/* ---------- Home dashboard ---------- */


const FlameIcon = ({ size = 20 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
    <path d="M12.5 2.5c.4 3-1.2 4.5-2.7 6.2C8.4 10.3 7.5 11.8 7.5 13.8c0 2.7 2.1 5 4.8 5s4.9-2.1 4.9-5c0-2.2-1.1-3.6-2.1-4.9-.3 1-.9 1.6-1.7 1.9.6-2.6.1-5.7-.9-8.3z" />
  </svg>
);

function Dashboard({
  subject, name, greeting, stats, courses, lastChat, onPractise, onOpenChat, onManageCourses, focus, onOpenTopic,
}: {
  subject: Subject;
  focus: { id: string; name: string; why: string } | null;
  onOpenTopic: (id: string, subject?: Subject) => void;
  name: string;
  greeting: string;
  stats: { id: Subject; label: string; n: number; avg: number; grade: string }[];
  courses: Course[];
  onManageCourses: () => void;
  lastChat: SavedChat | null;
  onPractise: (s: Subject) => void;
  onOpenChat: (c: SavedChat) => void;
}) {
  const { summaries, week } = useSummaries(courses, stats);
  return (
      <StyledHome
        subject={subject}
        name={name}
        greeting={greeting}
        courses={courses.map((c) => {
          const card = SUBJECT_CARDS.find((x) => x.id === c.subject)!;
          const st = stats.find((x) => x.id === c.subject);
          return { id: c.subject, name: card.name, code: card.code, colour: SUBJECT_THEME[c.subject].ring, yearLabel: `Year ${c.year}`, papers: { n: st?.n ?? 0, avg: st?.avg ?? 0, grade: st?.grade ?? "" } };
        })}
        summaries={summaries}
        week={week}
        focus={focus}
        lastChat={lastChat}
        onOpenChat={() => lastChat && onOpenChat(lastChat)}
        onOpenTopic={onOpenTopic}
        onPractise={onPractise}
        onManageCourses={onManageCourses}
      />
    );
}

/* ---------- Shared UI ---------- */

/** The composer, keyboard and chat history can all change the space left for
 * prompts without a window resize. Fit whole prompts, including wrapped text. */
function ChatWelcome({ name, prompts, children }: { name: string; prompts: string[]; children: ReactNode }) {
  const area = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const slot = area.current!;
    const content = slot.firstElementChild as HTMLElement;
    const suggestions = content.querySelector("section")!;
    const fit = () => {
      const rows = Array.from(suggestions.querySelectorAll("li"));
      suggestions.hidden = false;
      for (const row of rows) row.hidden = false;
      // Read the layout once per resize, even with large fonts or long questions.
      const top = content.getBoundingClientRect().top;
      const available = slot.getBoundingClientRect().height;
      const visible = rows.filter(row => row.getBoundingClientRect().bottom - top <= available - 1);
      for (const row of rows) row.hidden = !visible.includes(row);
      suggestions.hidden = !visible.length;
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(slot);
    observer.observe(content);
    return () => observer.disconnect();
  }, [name, prompts]);

  return (
    <div ref={area} className="m-welcome mx-auto flex h-full w-full max-w-2xl flex-col">
      <div className="my-auto flex shrink-0 flex-col">
        <h1 className="m-title text-center">What are we studying today{name ? `, ${name}` : ""}?</h1>
        {children}
      </div>
    </div>
  );
}

/** "Thinking..." that says more if the wait is long, so a slow reply doesn't look like a frozen one. */
function Waiting() {
  const [s, setS] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setS((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, []);
  return <span>{s < 8 ? "Thinking..." : s < 25 ? "Still working. Marking a full answer can take a little while." : "This is taking longer than usual. You can keep waiting, or reload and try again."}</span>;
}

/** Top-left brand: logo image, hairline divider, two-tone "Mobic AI". Lives inside a `group` button. */
const Brand = () => (
  <>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src="/icons/mobic-mark.svg?v=168fff" alt="" width="32" height="28" className="shrink-0" />
    <span className="font-display text-[19px] font-semibold tracking-tight underline-offset-4 group-hover:underline">
      Mobic <span className="text-[#168FFF]">AI</span>
    </span>
  </>
);

const Bar = ({ pct }: { pct: number }) => (
  <div className="h-[3px] w-full rounded-full bg-[color:var(--m-track)]">
    <div className="h-full rounded-full bg-ok" style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
  </div>
);

const GradePill = ({ grade, className = "" }: { grade: string; className?: string }) => (
  <span
    data-grade={grade}
    className={`m-grade inline-flex shrink-0 items-center justify-center rounded-full border px-2 py-0.5 text-[11px] font-semibold leading-none ${
      GRADE_STYLE[grade] ?? GRADE_STYLE.U
    } ${className}`}
  >
    {grade}
  </span>
);

const Label = ({ children }: { children: ReactNode }) => (
  <div className="mb-2 text-[13px] font-semibold text-[color:var(--m-muted)]">{children}</div>
);

const Heading = ({ children }: { children?: ReactNode }) => (
  <h4 className="!mb-3 !mt-8 !text-[20px] font-semibold leading-snug !text-[color:var(--m-heading)] first:!mt-0">{children}</h4>
);
const mdComponents: Components = {
  table: ({ children }) => (
    <div className="md-table !mt-5 first:!mt-0">
      <table>{children}</table>
    </div>
  ),
  h1: ({ children }) => <Heading>{children}</Heading>,
  h2: ({ children }) => <Heading>{children}</Heading>,
  h3: ({ children }) => <Heading>{children}</Heading>,
  h4: ({ children }) => <Heading>{children}</Heading>,
  p: ({ children }) => <p className="!mb-0 !mt-5 font-normal first:!mt-0 [h4+&]:!mt-0">{children}</p>,
  ul: ({ children }) => <ul className="!mb-0 !mt-5 space-y-5 font-normal first:!mt-0 [h4+&]:!mt-0">{children}</ul>,
  ol: ({ children }) => <ol className="!mb-0 !mt-5 space-y-5 font-normal first:!mt-0 [h4+&]:!mt-0">{children}</ol>,
  li: ({ children }) => <li className="!mb-0 font-normal [&:not(:first-child)]:!mt-5">{children}</li>,
};

const Md = ({ children, className = "" }: { children: string; className?: string }) => (
  <div className={`md space-y-5 font-normal !text-[17px] !leading-[1.8] !text-[color:var(--m-text)] ${className}`}>
    <ReactMarkdown disallowedElements={["img"]}
      remarkPlugins={[remarkGfm, remarkMath]}
      rehypePlugins={[[rehypeKatex, katexOpts]]}
      components={mdComponents}
    >
      {fixTex(children)}
    </ReactMarkdown>
  </div>
);

/** Exam-sheet Markdown: always dark sans-serif ink on white, whatever the app theme. */
const paperComponents: Components = {
  table: ({ children }) => (
    <div className="md-table !mt-2 overflow-x-auto first:!mt-0">
      <table>{children}</table>
    </div>
  ),
  h1: ({ children }) => <h4 className="!mb-1 !mt-3 font-bold">{children}</h4>,
  h2: ({ children }) => <h4 className="!mb-1 !mt-3 font-bold">{children}</h4>,
  h3: ({ children }) => <h4 className="!mb-1 !mt-3 font-bold">{children}</h4>,
  h4: ({ children }) => <h4 className="!mb-1 !mt-3 font-bold">{children}</h4>,
  p: ({ children }) => <p className="!mb-0 !mt-2 whitespace-pre-line first:!mt-0">{children}</p>,
  ul: ({ children }) => <ul className="!mb-0 !mt-2 list-disc space-y-1 pl-5 first:!mt-0">{children}</ul>,
  ol: ({ children }) => <ol className="!mb-0 !mt-2 list-decimal space-y-1 pl-5 first:!mt-0">{children}</ol>,
  li: ({ children }) => <li className="!mb-0">{children}</li>,
};

const PaperMd = ({
  children,
  className = "",
  size = "!text-[15.25px]",
  leading = "!leading-[1.55]",
}: {
  children: string;
  className?: string;
  size?: string;
  leading?: string;
}) => (
  <div className={`md font-sans !font-normal !text-neutral-950 ${leading} ${size} ${className}`}>
    <ReactMarkdown disallowedElements={["img"]}
      remarkPlugins={[remarkGfm, remarkMath]}
      rehypePlugins={[[rehypeKatex, katexOpts]]}
      components={paperComponents}
    >
      {fixTex(children)}
    </ReactMarkdown>
  </div>
);

/** Multiple-choice options, one per row, with bold letters. */
const Options = ({ options, className = "" }: { options: Segment[]; className?: string }) => (
  <>
    {options.map((o) => (
      <div key={o.label} className={`mt-2 flex items-start leading-relaxed ${className}`}>
        <span className="w-7 shrink-0 font-sans text-[15.25px] font-bold leading-relaxed text-neutral-950">{o.label}</span>
        <PaperMd className="min-w-0 flex-1" leading="!leading-relaxed">
          {o.text}
        </PaperMd>
      </div>
    ))}
  </>
);

/** Model answers get the same part-by-part line breaks as the question. */
const ModelAnswer = ({ text }: { text: string }) => {
  const { stem, parts } = splitParts(fixTex(text));
  return (
    <div className="space-y-2">
      {stem && <PaperMd leading="!leading-relaxed">{stem}</PaperMd>}
      {parts.map((p) => (
        <div key={p.label} className="flex items-start">
          <span className="w-7 shrink-0 font-sans text-[15.25px] leading-relaxed text-neutral-950">{p.label}</span>
          <PaperMd className="min-w-0 flex-1" leading="!leading-relaxed">
            {p.text}
          </PaperMd>
        </div>
      ))}
    </div>
  );
};

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="border-t border-[color:var(--m-divider)] pt-6">
    <div className="mb-3 text-[13px] font-semibold text-[color:var(--m-muted)]">{title}</div>
    {children}
  </div>
);

function Reply({ m, busy, onStep, onRegenerate }: { onRegenerate?: () => void; m: UIMsg; busy: boolean; onStep: (s: string) => void }) {
  const [copyState, setCopyState] = useState("");
  useEffect(() => {
    if (!copyState) return;
    const timer = window.setTimeout(() => setCopyState(""), 2000);
    return () => window.clearTimeout(timer);
  }, [copyState]);
  const d = m.data;
  if (!d) return null;
  // Defensive: chats saved by older versions may be missing some arrays.
  const markScheme = d.markScheme ?? [];
  const traps = d.examinerTraps ?? [];
  const nextSteps = d.nextSteps ?? [];
  const off = d.specTag === "OFF_TOPIC";
  const showTag = !!d.specTag && !off && d.specTag !== "General";
  const pct = d.score !== null && d.score !== undefined && d.maxMarks ? Math.round((d.score / d.maxMarks) * 100) : null;
  const exFirst = markScheme.length === 0;

  const explanation = d.explanation && <Md>{d.explanation}</Md>;

  /** Everything in this reply, in reading order, for the Listen button. */
  const spokenText = () =>
    [
      pct !== null ? `You scored ${d.score} out of ${d.maxMarks} marks, ${pct} percent.` : "",
      pct !== null && d.summary ? d.summary : "",
      markScheme.length ? `Mark scheme. ${markScheme.map((p, i) => `Point ${i + 1}. ${p}`).join(" ")}` : "",
      d.working ? `${exFirst && !off ? "Worked example" : "Working"}. ${d.working}` : "",
      traps.length ? `Examiner traps. ${traps.join(" ")}` : "",
      d.explanation ?? "",
    ]
      .filter(Boolean)
      .join("\n\n");

  return (
    <div className="w-full max-w-3xl space-y-6">
      {pct !== null && (
        <div className="space-y-3">
          <div className="flex items-center gap-4">
            <span className="shrink-0 text-2xl font-semibold tabular-nums text-[color:var(--m-heading)]">{d.score}/{d.maxMarks}</span>
            <div>
              <div className="font-display text-lg font-semibold text-[color:var(--m-heading)]">{pct}% of the marks</div>
              <div className="text-sm text-[color:var(--m-muted)]">Marked against the mark scheme</div>
            </div>
          </div>
          <Bar pct={pct} />
          {d.summary && <Md>{d.summary}</Md>}
        </div>
      )}
      {markScheme.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-[color:var(--m-border)] bg-[color:var(--m-surface)]">
          <div className="flex items-center justify-between border-b border-[color:var(--m-divider)] px-5 py-3">
            <span className="font-display text-[15px] font-semibold text-[color:var(--m-heading)]">Mark scheme</span>
            <span className="rounded-full bg-mark/15 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-[color:var(--m-error-text)]">{markScheme.length} marking points</span>
          </div>
          <ul className="divide-y divide-[color:var(--m-divider)]">
            {markScheme.map((p, i) => (
              <li key={i} className="flex items-start gap-3 px-5 py-3">
                <svg aria-hidden className="mt-1 h-4 w-4 shrink-0 text-mark" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M4 13l5 5L20 6" /></svg>
                <Md className="min-w-0 flex-1">{p}</Md>
              </li>
            ))}
          </ul>
        </div>
      )}
      {exFirst && explanation}
      {d.working && (
        <Section title={exFirst && !off ? "Worked example" : "Working"}>
          <Md>{d.working}</Md>
        </Section>
      )}
      {traps.length > 0 && (
        <Section title="Examiner traps">
          <ul className="space-y-5">
            {traps.map((t, i) => (
              <li key={i} className="flex gap-3">
                <span className="mt-[15px] h-px w-2 shrink-0 bg-[color:var(--m-faint)]" />
                <Md className="min-w-0 flex-1">{t}</Md>
              </li>
            ))}
          </ul>
        </Section>
      )}
      {!exFirst && explanation && <div className="border-t border-[color:var(--m-divider)] pt-6">{explanation}</div>}
      <div className="m-reply-tools !mt-3 -ml-2 flex flex-wrap items-center gap-0.5 text-[color:var(--m-muted)] print:hidden">
        <button type="button" className="m-icon-button" aria-label="Copy reply" title="Copy reply"
          onClick={async () => setCopyState(await copyText(spokenText()) ? "Copied" : "Couldn’t copy")}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            {copyState === "Copied" ? <path d="m5 12 4 4 10-10" /> : <><rect x="8" y="8" width="13" height="13" rx="3"/><path d="M5 16a3 3 0 0 1-2-3V6a3 3 0 0 1 3-3h7a3 3 0 0 1 3 2"/></>}
          </svg>
        </button>
        {onRegenerate && (
          <button type="button" className="m-icon-button disabled:opacity-40" disabled={busy} onClick={onRegenerate} aria-label="Regenerate reply" title="Regenerate reply">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M3 10a9 9 0 0 1 15-4l2 2m0-5v5h-5m6 6a9 9 0 0 1-15 4l-2-2m0 5v-5h5"/></svg>
          </button>
        )}
        <ListenButton compact className="m-icon-button" getText={spokenText} subject="this reply" />
        <span role="status" className="text-xs">{copyState}</span>
        {showTag && <span className="ml-auto max-w-full truncate pl-2 text-xs" title={d.specTag}>{d.specTag}</span>}
      </div>
      {nextSteps.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {nextSteps.map((s, i) => (
            <button
              key={i}
              disabled={busy}
              onClick={() => onStep(s)}
              className="rounded-lg px-2 py-2 text-left text-sm text-[color:var(--m-muted)] hover:bg-[color:var(--m-track)] hover:text-[color:var(--m-text)] disabled:opacity-40"
            >
              {s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const Pill = ({ on, onClick, children, className = "" }: { on: boolean; onClick: () => void; children: ReactNode; className?: string }) => (
  <button
    onClick={onClick}
    aria-pressed={on}
    className={`rounded-full px-3.5 py-1.5 text-[13px] font-medium transition ${
      on ? "bg-primary text-white" : "bg-[color:var(--m-track)] text-[color:var(--m-heading)] hover:brightness-95"
    } ${className}`}
  >
    {children}
  </button>
);

const TopicCard = ({ on, onClick, num, name, wide = false }: { on: boolean; onClick: () => void; num: string; name: string; wide?: boolean }) => (
  <button
    onClick={onClick}
    aria-pressed={on}
    className={`flex min-h-12 items-center gap-2 rounded-lg px-3 py-2 text-left transition-colors ${wide ? "col-span-full" : ""} ${
      on ? "bg-primary/10" : "hover:bg-[color:var(--m-box)]"
    }`}
  >
    {wide ? (
      <svg aria-hidden className="w-9 shrink-0 text-[color:var(--m-accent-text)]" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
        <path d="m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5" />
      </svg>
    ) : <span className="min-w-9 shrink-0 text-[13px] font-semibold tabular-nums text-[color:var(--m-accent-text)]">{num}</span>}
    <span className={`min-w-0 flex-1 text-[14px] leading-snug ${on ? "font-semibold text-[color:var(--m-heading)]" : "text-[color:var(--m-text)]"}`}>{name}</span>
    {on && (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0 text-[color:var(--m-accent-text)]">
        <path d="M4 13l5 5L20 6" />
      </svg>
    )}
  </button>
);

const SettingsIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
    <circle cx="12" cy="12" r="6.5" />
    <circle cx="12" cy="12" r="2.2" />
    <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1" />
  </svg>
);

const PaperIcon = ({ size = 14 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0">
    <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
    <path d="M14 3v5h5M9 13h6M9 17h6" />
  </svg>
);

const HomeIcon = ({ size = 14 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0">
    <path d="M3 10.5 12 3l9 7.5" />
    <path d="M5 9v11h14V9" />
  </svg>
);

const ChatIcon = ({ size = 14 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0">
    <path d="M21 12a8 8 0 0 1-11.7 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" />
  </svg>
);

/** A chess pawn: round head, collar, tapered body and base. */
const PracticeIcon = ({ size = 14 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0">
    <rect x="4" y="3" width="16" height="18" rx="2" />
    <path d="M9.2 8.5a2.8 2.8 0 1 1 4 2.5c-.8.5-1.2 1-1.2 1.8M12 16.5h.01" />
  </svg>
);
const ProgressIcon = ({ size = 14 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0">
    <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
  </svg>
);
const NotesIcon = ({ size = 14 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0">
    <path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 21V5M9 8h6M9 12h6" />
  </svg>
);
const GamesIcon = ({ size = 14 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0">
    <rect x="3" y="7" width="18" height="11" rx="4" />
    <path d="M8 10v5M5.5 12.5h5M15.5 11.5h.01M18 13.5h.01" />
  </svg>
);
const ChessIcon = ({ size = 14 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0">
    <circle cx="12" cy="6.5" r="3" />
    <path d="M9 11.5h6" />
    <path d="M10 11.5c0 3-1.5 4.5-3 6.5h10c-1.5-2-3-3.5-3-6.5" />
    <path d="M5.5 21h13" />
  </svg>
);

/** Two stacked cards. */
const CardsIcon = ({ size = 14 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0">
    <rect x="3" y="8" width="14" height="12" rx="2" />
    <path d="M7 4h12a2 2 0 0 1 2 2v10" />
  </svg>
);

/** A conical flask. */
const FlaskIcon = ({ size = 14 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0">
    <path d="M9 3h6M10 3v6l-5.5 9.5A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.5-2.5L14 9V3" />
    <path d="M7.5 15h9" />
  </svg>
);

/** Big navigation button used at the top of the sidebar. */
const NavItem = ({
  href,
  active,
  onClick,
  icon,
  children,
}: {
  href: string;
  active: boolean;
  onClick: () => void;
  icon: ReactNode;
  children: ReactNode;
}) => (
  <a
    href={href}
    onClick={(event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
      event.preventDefault();
      onClick();
    }}
    aria-current={active ? "page" : undefined}
    className={`flex min-h-10 w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-[15px] transition-colors ${
      active
        ? "bg-[color:var(--m-track)] font-medium text-[color:var(--m-heading)]"
        : "font-normal text-[color:var(--m-muted)] hover:bg-[color:var(--m-track)] hover:text-[color:var(--m-heading)]"
    }`}
  >
    <span className="grid size-5 shrink-0 place-items-center" aria-hidden>{icon}</span>
    {children}
  </a>
);

function ContactRow({ label, value, href, external }: Contact) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(t);
  }, [copied]);
  return (
    <div className="flex items-center gap-3 rounded-xl border border-[color:var(--m-border)] bg-[color:var(--m-surface)] px-3 py-2.5">
      <div className="min-w-0 flex-1">
        <div className="text-[11px] uppercase tracking-wider text-[color:var(--m-faint)]">{label}</div>
        <a
          href={href}
          target={external ? "_blank" : undefined}
          rel={external ? "noopener noreferrer" : undefined}
          className={`block break-all text-sm underline-offset-4 hover:underline ${
            external ? "text-[color:var(--m-accent-text)]" : "text-[color:var(--m-text)]"
          }`}
        >
          {value}
        </a>
      </div>
      <button
        onClick={async () => setCopied(await copyText(external ? href : value))}
        aria-label={`Copy ${label.toLowerCase()}`}
        className="flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-[color:var(--m-border)] bg-[color:var(--m-canvas)] px-2.5 py-1.5 text-xs text-[color:var(--m-muted)] transition hover:border-[color:var(--m-border-strong)] hover:text-[color:var(--m-text)]"
      >
        {copied && (
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="m5 12 5 5 9-10" />
          </svg>
        )}
        <span aria-live="polite">{copied ? "Copied!" : "Copy"}</span>
      </button>
    </div>
  );
}

/**
 * The one place to switch course, in the top bar of every page. With a single course there is nothing to
 * switch, so it is plain text (courses are added from Home or Settings).
 */
function CourseSwitcher({
  courses,
  subject,
  year,
  onPick,
  onManage,
}: {
  courses: Course[];
  subject: Subject;
  year: Year;
  onPick: (s: Subject) => void;
  onManage: () => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        btnRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);
  const card = SUBJECT_CARDS.find((c) => c.id === subject);
  if (!card) return null;
  const label = (
    <>
      <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: SUBJECT_THEME[subject].ring }} />
      <span className="truncate font-semibold text-[color:var(--m-heading)]">{card.name}</span>
      <span className="hidden truncate text-xs text-[color:var(--m-muted)] sm:inline">
        {card.code} · {yearLabel(year)}
      </span>
    </>
  );
  if (courses.length <= 1) return <div className="flex min-w-0 items-center gap-2 text-sm">{label}</div>;
  return (
    <div ref={ref} className="relative min-w-0">
      <button
        ref={btnRef}
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls="course-menu"
        className="flex min-h-10 min-w-0 max-w-[calc(100%+0.5rem)] items-center gap-2 rounded-lg px-2 text-sm transition hover:bg-[color:var(--m-surface)] -ml-2"
      >
        {label}
        <span className="sr-only">, change course</span>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={`shrink-0 text-[color:var(--m-muted)] transition ${open ? "rotate-180" : ""}`}>
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      {open && (
        <>
        {/* Catches the tap that closes the menu, so it never also presses whatever is underneath. */}
        <div aria-hidden className="fixed inset-0 z-20" onClick={() => setOpen(false)} />
        <div id="course-menu" className="absolute left-0 top-full z-30 mt-1 flex max-h-[calc(100dvh-5rem)] w-72 max-w-[calc(100vw/var(--zoom)-2rem)] flex-col rounded-xl border border-[color:var(--m-border)] bg-[color:var(--m-canvas)] p-1.5 shadow-lg">
          <ul className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            {courses.map((c) => {
              const k = SUBJECT_CARDS.find((x) => x.id === c.subject);
              const on = c.subject === subject;
              return (
                <li key={c.subject}>
                  <button
                    onClick={() => {
                      setOpen(false);
                      onPick(c.subject);
                    }}
                    aria-current={on ? "true" : undefined}
                    className={`flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm transition hover:bg-[color:var(--m-surface)] ${on ? "bg-primary/10" : ""}`}
                  >
                    <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: SUBJECT_THEME[c.subject].ring }} />
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold text-[color:var(--m-heading)]">{k?.name}</span>
                      <span className="block text-xs text-[color:var(--m-muted)]">
                        {k?.code} · {yearLabel(c.year)}
                      </span>
                    </span>
                    {on && (
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0 text-[color:var(--m-accent-text)]">
                        <path d="m5 12 5 5L20 7" />
                      </svg>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="mt-1 shrink-0 border-t border-[color:var(--m-divider)] pt-1">
            <button
              onClick={() => {
                setOpen(false);
                onManage();
              }}
              className="flex min-h-11 w-full items-center rounded-lg px-3 text-left text-sm font-semibold text-[color:var(--m-accent-text)] transition hover:bg-[color:var(--m-surface)]"
            >
              Add or change courses
            </button>
          </div>
        </div>
        </>
      )}
    </div>
  );
}

/** Change the name the app greets the student with. */
function NameSetting({ name, onName }: { name: string; onName: (name: string) => void }) {
  const [value, setValue] = useState(name);
  const [saved, setSaved] = useState(false);
  const cleaned = value.trim().replace(/\s+/g, " ");
  const changed = cleaned !== name;
  return (
    <section aria-labelledby="set-name">
      <h3 id="set-name" className="mb-2 text-[13px] font-semibold text-[color:var(--m-muted)]">
        Your name
      </h3>
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          onName(cleaned);
          setValue(cleaned);
          setSaved(true);
        }}
      >
        <label htmlFor="set-name-input" className="sr-only">
          Your first name
        </label>
        <input
          id="set-name-input"
          type="text"
          value={value}
          maxLength={MAX_NAME_LENGTH}
          autoComplete="given-name"
          spellCheck={false}
          placeholder="Your first name"
          onChange={(e) => {
            setValue(e.target.value);
            setSaved(false);
          }}
          className="min-h-11 min-w-0 flex-1 rounded-xl border-2 border-[color:var(--m-field)] bg-[color:var(--m-surface)] px-3 text-[color:var(--m-heading)] outline-none placeholder:text-[color:var(--m-faint)] focus:border-primary"
        />
        <button
          type="submit"
          disabled={!changed}
          className="min-h-11 cursor-pointer rounded-full bg-[color:var(--m-track)] px-5 text-sm font-semibold text-[color:var(--m-heading)] transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Save name
        </button>
      </form>
      <p role="status" className={saved ? "mt-1.5 text-sm text-[color:var(--m-text)]" : "sr-only"}>
        {saved ? (cleaned ? `Saved. We'll call you ${cleaned}.` : "Saved. We won't use a name.") : ""}
      </p>
    </section>
  );
}

function SettingsModal({
  appearance,
  resolved,
  onChange,
  courses,
  onManageCourses,
  onTour,
  onClose,
  name,
  onName,
}: {
  name: string;
  onName: (name: string) => void;
  courses: Course[];
  onManageCourses: () => void;
  onTour: () => void;
  appearance: Appearance;
  resolved: ResolvedTheme;
  onChange: (patch: Partial<Appearance>) => void;
  onClose: () => void;
}) {
  const sections = ["Appearance", "Profile", "About"] as const;
  const [section, setSection] = useState<(typeof sections)[number]>("Appearance");
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector("dialog[open]")) onCloseRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      before?.focus();
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4 pb-[max(1rem,calc(var(--sab)/var(--zoom)))] pt-[max(1rem,calc(var(--sat)/var(--zoom)))] print:hidden"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
        className="flex max-h-[calc((100dvh-var(--sat)-var(--sab)-32px)/var(--zoom))] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[color:var(--m-border)] bg-[color:var(--m-canvas)] m-dialog-shadow"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-[color:var(--m-divider)] px-5 py-2">
          <h2 id="settings-title" className="text-lg font-semibold text-[color:var(--m-heading)]">
            Settings
          </h2>
          <div className="ml-auto mr-2"><More /></div>
          <button
            ref={closeRef}
            onClick={onClose}
            aria-label="Close settings"
            className="m-icon-button text-[color:var(--m-muted)] transition hover:bg-[color:var(--m-surface)] hover:text-[color:var(--m-text)]"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>

        <div role="group" aria-label="Settings sections" className="flex shrink-0 flex-wrap gap-1 border-b border-[color:var(--m-divider)] px-3 py-2">
          {sections.map((item) => (
            <button key={item} type="button" onClick={() => setSection(item)} aria-pressed={section === item}
              className="min-h-10 flex-1 rounded-lg px-2 text-sm font-medium text-[color:var(--m-muted)] hover:bg-[color:var(--m-track)] aria-pressed:bg-primary/10 aria-pressed:text-[color:var(--m-accent-text)]">
              {item}
            </button>
          ))}
        </div>
        <div hidden={section !== "Appearance"} className="m-settings">
          <AppearanceSettings appearance={appearance} resolved={resolved} onChange={onChange} />
        </div>
        <div hidden={section !== "Profile"} className="m-settings">
          <NameSetting name={name} onName={onName} />

          <section aria-labelledby="set-courses">
            <h3 id="set-courses" className="mb-2 text-[13px] font-semibold text-[color:var(--m-muted)]">
              Your courses
            </h3>
            <ul className="mb-3 divide-y divide-[color:var(--m-border)] border-y border-[color:var(--m-border)] text-sm">
              {courses.map((c) => (
                <li key={c.subject} className="flex items-center justify-between gap-3 py-2">
                  <span className="font-medium text-[color:var(--m-text)]">{SUBJECTS.find((x) => x.id === c.subject)?.label}</span>
                  <span className="text-[color:var(--m-muted)]">{yearLabel(c.year)}</span>
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={onManageCourses}
              className="cursor-pointer rounded-xl border-2 border-[color:var(--m-field)] px-4 py-2 text-sm font-semibold text-[color:var(--m-text)] transition hover:border-primary-light"
            >
              Add or change courses
            </button>
          </section>

          <InstallApp />
        </div>
        <div hidden={section !== "About"} className="m-settings">

          <section aria-labelledby="set-tour">
            <h3 id="set-tour" className="mb-2 text-[13px] font-semibold text-[color:var(--m-muted)]">
              New to Mobic?
            </h3>
            <div className="mb-3"><VideoWalkthrough /></div>
            <button
              type="button"
              onClick={onTour}
              className="cursor-pointer rounded-xl border-2 border-[color:var(--m-field)] px-4 py-2 text-sm font-semibold text-[color:var(--m-text)] transition hover:border-primary-light"
            >
              Take the tour
            </button>
          </section>

          <section>
            <Label>About Mobic AI</Label>
            <p className="text-sm leading-relaxed text-[color:var(--m-muted)]">
              Mobic AI is an AI-powered UK A-Level revision assistant built specifically for{" "}
              <strong className="font-semibold text-[color:var(--m-text)]">Biology, Chemistry, Maths, Physics, Further Maths, Computer Science and Economics</strong>
              {" "}across AQA, Edexcel and OCR. It offers step-by-step concept
              breakdowns, specification-aligned mark schemes, worked examples and photo marking of handwritten work.
            </p>
          </section>

          <section>
            <Label>Credits &amp; contact</Label>
            <p className="mb-3 text-sm leading-relaxed text-[color:var(--m-muted)]">
              Built and managed by <strong className="font-semibold text-[color:var(--m-text)]">Omar Hawamda</strong>, a 17-year-old UK sixth-form student
              studying A-Level Biology, Chemistry, and Mathematics.
            </p>
            <p className="mb-1 text-sm leading-relaxed text-[color:var(--m-muted)]">
              Also developed by <strong className="font-semibold text-[color:var(--m-text)]">Samuel Martin</strong>, a UK sixth-form student
              studying Computer Science, Economics and Electronics.
            </p>
            <p className="mb-3 text-xs leading-relaxed text-[color:var(--m-muted)]">GitHub profile linked in the README.</p>
            <div className="space-y-2">
              {CONTACTS.map((c) => (
                <ContactRow key={c.label} {...c} />
              ))}
            </div>
          </section>

          <section>
            <Label>Disclaimer</Label>
            <p className="rounded-xl border border-[color:var(--m-border)] bg-[color:var(--m-box)] px-3 py-2.5 text-xs leading-relaxed text-[color:var(--m-muted)]">
              Mobic AI is an independent student-built revision aid and is not affiliated with, endorsed by, or officially connected to AQA,
              Pearson Edexcel, or Ofqual. AI-generated explanations and mark estimates may occasionally contain errors—always verify key
              points against official exam board specifications and mark schemes.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}

type HistoryFilter = "all" | Subject;

/** Dated list of every saved practice paper, filterable by subject, with per-entry delete. */
function HistoryModal({
  records,
  initial,
  onDelete,
  onClose,
}: {
  records: PaperRecord[];
  initial: HistoryFilter;
  onDelete: (id: string) => void;
  onClose: () => void;
}) {
  const [filter, setFilter] = useState<HistoryFilter>(initial);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      before?.focus();
    };
  }, []);

  const shown = useMemo(
    () =>
      records
        .filter((r) => filter === "all" || r.subject === filter)
        .sort((a, b) => b.dateISO.localeCompare(a.dateISO)),
    [records, filter],
  );
  const filters: { id: HistoryFilter; label: string }[] = [{ id: "all", label: "All" }, ...SUBJECTS];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4 pb-[max(1rem,calc(var(--sab)/var(--zoom)))] pt-[max(1rem,calc(var(--sat)/var(--zoom)))] print:hidden"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="history-title"
        className="flex max-h-[calc((100dvh-var(--sat)-var(--sab)-32px)/var(--zoom))] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[color:var(--m-border)] bg-[color:var(--m-canvas)] m-dialog-shadow"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-[color:var(--m-divider)] px-5 py-3.5">
          <h2 id="history-title" className="text-base font-semibold text-[color:var(--m-heading)]">
            Paper history
          </h2>
          <div className="ml-auto mr-2"><More /></div>
          <button
            ref={closeRef}
            onClick={onClose}
            aria-label="Close paper history"
            className="cursor-pointer rounded-lg p-1.5 text-[color:var(--m-muted)] transition hover:bg-[color:var(--m-surface)] hover:text-[color:var(--m-text)]"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>

        <div className="flex shrink-0 flex-wrap gap-2 border-b border-[color:var(--m-divider)] px-5 py-3">
          {filters.map((f) => (
            <Pill key={f.id} on={filter === f.id} onClick={() => setFilter(f.id)}>
              {f.label}
            </Pill>
          ))}
        </div>

        <div className="overflow-y-auto px-5 py-4">
          {shown.length === 0 ? (
            <p className="py-8 text-center text-sm text-[color:var(--m-faint)]">
              No papers saved yet. Mark a practice paper and choose Save Score to Tracker.
            </p>
          ) : (
            <ul className="space-y-2">
              {shown.map((r) => (
                <li
                  key={r.id}
                  className="flex items-center gap-3 rounded-xl border border-[color:var(--m-border)] bg-[color:var(--m-surface)] px-3 py-2.5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm text-[color:var(--m-text)]">
                      {SUBJECTS.find((s) => s.id === r.subject)?.label} · {r.topic}
                    </div>
                    <div className="truncate text-[11px] text-[color:var(--m-faint)]">
                      {new Date(r.dateISO).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}{" "}
                      · {r.year === 12 ? "Year 12 (AS)" : "Year 13"}
                    </div>
                  </div>
                  <div className="shrink-0 text-right text-sm text-[color:var(--m-text)]">
                    <div className="font-medium">
                      {r.score} / {r.totalMarks}
                    </div>
                    <div className="text-[11px] text-[color:var(--m-muted)]">{r.percentage.toFixed(1)}%</div>
                  </div>
                  <GradePill grade={r.grade} className="w-9" />
                  <button
                    onClick={() => onDelete(r.id)}
                    aria-label="Delete this saved paper"
                    className="shrink-0 cursor-pointer rounded-lg p-1.5 text-[color:var(--m-faint)] transition hover:bg-[color:var(--m-box)] hover:text-[color:var(--m-text)]"
                  >
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
                      <path d="M6 6l12 12M18 6 6 18" />
                    </svg>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

/* ---------- Exam Papers view ---------- */

const sheetBtn =
  "rounded border border-neutral-300 bg-white px-3 py-1 font-sans text-[13px] text-neutral-700 transition hover:bg-neutral-100 print:hidden";
const questionBtn = sheetBtn + " max-sm:px-1 max-sm:leading-tight";

const markLabel = (n: number) => `[${n} mark${n === 1 ? "" : "s"}]`;

/** Right-aligned mark allocation at the end of a single-part or multiple-choice question. */
const Marks = ({ n }: { n: number }) =>
  n > 0 ? (
    <div className="mt-1 text-right">
      <span className="whitespace-nowrap font-sans text-[15.25px] font-bold text-neutral-950">{markLabel(n)}</span>
    </div>
  ) : null;

const msCell = "border border-neutral-400 px-2 py-1.5 align-top";

/** Examiner-style table: Part | Marking Guidance | Marks. */
function MarkSchemeTable({ number, q }: { number: number; q: NQ }) {
  const rows = toMSRows(q.ms);
  if (rows.length === 0) {
    return <p className="mt-3 font-sans text-[13.5px] italic text-neutral-600">No mark scheme available.</p>;
  }
  const { parts } = layoutQuestion(q);
  const wholeLabel =
    parts.length === 0
      ? `Q${number}`
      : parts.length === 1
        ? parts[0].label
        : `${parts[0].label}–${parts[parts.length - 1].label}`;
  // Consecutive rows for the same part share one "Part" cell.
  const groups: MSRow[][] = [];
  for (const row of rows) {
    const last = groups[groups.length - 1];
    if (last && last[0].part === row.part) last.push(row);
    else groups.push([row]);
  }
  return (
    <table className="mt-3 w-full table-fixed border-collapse border border-neutral-400 font-sans text-[13.5px] text-neutral-950">
      <caption className="sr-only">Mark scheme for question {number}</caption>
      <thead>
        <tr className="bg-neutral-100">
          <th scope="col" className={`${msCell} w-12 text-left font-bold sm:w-16`}>
            Part
          </th>
          <th scope="col" className={`${msCell} text-left font-bold`}>
            Marking Guidance
          </th>
          <th scope="col" className={`${msCell} w-14 text-center font-bold sm:w-16`}>
            Marks
          </th>
        </tr>
      </thead>
      <tbody>
        {groups.map((group, g) => {
          const part = group[0].part;
          // If no row states its own marks, show the total for that part (or the question) once.
          const untagged = group.every((r) => !r.marks);
          const groupTotal = part
            ? (parts.find((p) => p.label.toLowerCase() === part)?.marks ?? 0)
            : groups.length === 1
              ? q.marks
              : 0;
          return group.map((row, r) => (
            <tr key={`${g}-${r}`}>
              {r === 0 && (
                <td rowSpan={group.length} className={`${msCell} break-words`}>
                  {part || (groups.length === 1 ? wholeLabel : "—")}
                </td>
              )}
              <td className={msCell}>
                <PaperMd size="!text-[13.5px]" className="min-w-0 overflow-x-auto break-words">
                  {row.guidance}
                </PaperMd>
              </td>
              {untagged ? (
                r === 0 && (
                  <td rowSpan={group.length} className={`${msCell} text-center font-bold`}>
                    {groupTotal || "—"}
                  </td>
                )
              ) : (
                <td className={`${msCell} text-center font-bold`}>{row.marks}</td>
              )}
            </tr>
          ));
        })}
      </tbody>
    </table>
  );
}

/** Inline AI tutor shown directly under an exam question. */
function TutorDrawer({
  n,
  t,
  onDraft,
  onAsk,
  onRetry,
  onClose,
}: {
  n: number;
  t: Tutor;
  onDraft: (v: string) => void;
  onAsk: () => void;
  onRetry: () => void;
  onClose: () => void;
}) {
  const visible = t.msgs.filter((m) => !m.hidden);
  return (
    <div className="rounded border border-primary/30 bg-neutral-50 px-4 py-3 print:hidden">
      <div className="mb-2 flex items-center justify-between">
        <div className="font-sans text-[11px] font-semibold uppercase tracking-wider text-[#1D4ED8]">AI tutor · Q{n}</div>
        <button onClick={onClose} aria-label={`Close tutor for question ${n}`} className="font-sans text-[12px] text-neutral-600 hover:text-neutral-950">
          Close
        </button>
      </div>

      <div className="space-y-3">
        {visible.map((m, i) =>
          m.role === "user" ? (
            <div key={i} className="flex justify-end">
              <div className="max-w-[90%] rounded-lg bg-white px-3 py-1.5 font-sans text-[14px] text-neutral-950 ring-1 ring-neutral-300">{m.content}</div>
            </div>
          ) : (
            <PaperMd key={i} leading="!leading-relaxed">
              {m.content}
            </PaperMd>
          ),
        )}
        {t.loading && (
          <div role="status" className="flex items-center gap-2 font-sans text-[13px] text-neutral-600">
            <span className="flex gap-1" aria-hidden>
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-neutral-500 [animation-delay:-0.3s]" />
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-neutral-500 [animation-delay:-0.15s]" />
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-neutral-500" />
            </span>
            Thinking...
          </div>
        )}
        {t.error && (
          <div role="alert" className="flex flex-wrap items-center gap-3 rounded border border-red-300 bg-red-50 px-3 py-2 font-sans text-[13px] text-red-800">
            <span className="min-w-0 flex-1">{t.error}</span>
            <button onClick={onRetry} className={sheetBtn}>
              Try again
            </button>
          </div>
        )}
      </div>

      <div className="mt-3 flex items-center gap-2">
        <input
          value={t.draft}
          onChange={(e) => onDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) {
              e.preventDefault();
              onAsk();
            }
          }}
          disabled={t.loading}
          placeholder={`Ask a follow-up about Q${n}...`}
          aria-label={`Ask a follow-up about question ${n}`}
          className="min-w-0 flex-1 rounded border border-neutral-300 bg-white px-3 py-1.5 font-sans text-[14px] text-neutral-950 outline-none placeholder:text-neutral-500 focus:border-primary disabled:opacity-60"
        />
        <button
          onClick={onAsk}
          disabled={t.loading || !t.draft.trim()}
          className="rounded border border-primary bg-primary px-3 py-1.5 font-sans text-[13px] font-medium text-white transition hover:brightness-90 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Ask
        </button>
      </div>
    </div>
  );
}

function ExamView({
  subject,
  year,
  onSwitchToBiology,
  onSavePaper,
  onRevise,
  start,
  onStarted,
  onOpenTopic,
}: {
  subject: Subject;
  year: Year;
  start: string | null;
  onStarted: () => void;
  onOpenTopic: (topicName: string) => void;
  onRevise: (topic: string) => void;
  onSwitchToBiology: () => void;
  onSavePaper: (r: PaperRecord) => void;
}) {
  const settings = useAppearance();
  const [bank, setBank] = useState<PaperQuestion[] | null>(null); // loaded on demand, one file per subject
  const [bankFailed, setBankFailed] = useState(false);
  useEffect(() => {
    let live = true;
    loadQuestions(subject).then((b) => live && setBank(b)).catch(() => live && setBankFailed(true));
    return () => {
      live = false;
    };
  }, [subject]);
  const subjectName = SUBJECTS.find((s) => s.id === subject)?.label ?? "";
  const [setup] = useState(() => new URLSearchParams(location.search));
  const initialTopics = (setup.get("topics") || setup.get("topic") || "").split(",").flatMap(id => getTopic(subject,id)?.name ?? []);
  const [allTopics, setAllTopics] = useState(!initialTopics.length);
  const [topicQuery, setTopicQuery] = useState("");
  const paperStart = useRef<HTMLDivElement>(null);
  const [sel, setSel] = useState<string[]>(initialTopics);
  const [chemPaper, setChemPaper] = useState<ChemPaper | null>(CHEM_PAPERS.find(p => p.endsWith(setup.get("paper") || "-")) ?? null); // AQA 7405 paper filter (Chemistry only)
  const [count, setCount] = useState(() => Math.min(20,Math.max(1,Math.floor(Number(setup.get("count")) || 8))));
  const [paper, setPaper] = useState<NQ[] | null>(null);
  const [meta, setMeta] = useState<PaperMeta | null>(null);
  const [showModel, setShowModel] = useState<Record<string, boolean>>({});
  const [showMS, setShowMS] = useState<Record<string, boolean>>({});
  const [scores, setScores] = useState<Record<string, string>>({}); // per-question self-marks, by q.key
  const [saved, setSaved] = useState(false);
  const paperUid = useRef(setup.get("sheet") || uid());
  const [tutor, setTutor] = useState<Record<string, Tutor>>({}); // cached by bank question id

  const isChem = subject === "aqa-chemistry";
  const activePaper: ChemPaper | null = isChem ? chemPaper : null;

  const pool = useMemo(() => (bank ?? []).map(toNQ).filter((q) => inYear(subject, year, q)), [bank, subject, year]);
  const topics = useMemo(
    () =>
      Array.from(new Set(pool.map((q) => q.topic).filter(Boolean))).sort((a, b) =>
        a.localeCompare(b, undefined, { numeric: true }),
      ),
    [pool],
  );
  const visibleTopics = topics.filter((name) => name.toLowerCase().includes(topicQuery.trim().toLowerCase()));
  // A Paper pill and a Topic pill are mutually exclusive: when a paper is active the topic filter is ignored.
  const filtered = activePaper
    ? pool.filter((q) => q.papers?.includes(activePaper))
    : allTopics
      ? pool.filter(q => !q.optIn)
      : pool.filter((q) => sel.includes(q.topic));

  const topicKeys = (names: string[]) => allTopicsOf(subject).filter(t => names.includes(t.name)).map(t => t.id).join(",");
  const stateKey = "paper." + subject + "." + paperUid.current;
  useEffect(() => {
    if (!bank || !setup.has("questions")) return;
    const ids = Array.from(new Set(setup.get("questions")!.split(","))).slice(0,20);
    const questions = ids.flatMap(id => pool.find(q => q.id === id) ?? []);
    if (!questions.length) return;
    setPaper(questions);
    setMeta({subject, year, topics: Array.from(new Set(questions.map(q => q.topic))), paper: activePaper,
      total: questions.reduce((sum,q) => sum + q.marks,0)});
    const local = readRound<{showModel: typeof showModel; showMS: typeof showMS; scores: typeof scores; saved: boolean}>(stateKey);
    if (local) {
      setShowModel(Object.fromEntries(Object.entries(local.showModel).filter(([key]) => local.showMS[key])));
      setShowMS(local.showMS);
      setScores(local.scores);
      setSaved(local.saved);
    }
    // Restore only when the bank arrives. Later changes belong to the next paper.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bank]);
  useEffect(() => {
    if (paper) saveRound(stateKey, {showModel,showMS,scores,saved});
  }, [paper,stateKey,showModel,showMS,scores,saved]);
  useEffect(() => {
    if (location.pathname !== "/papers" && location.pathname !== "/exam") return;
    updateQuery({topics: topicKeys(sel), topic:null, paper: activePaper?.slice(-1), count},true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel,activePaper,count]);

  /** Topics where the student has marked questions, weakest first. Only topics under 70% are suggested. */
  const weak = useMemo(() => {
    if (!paper) return [];
    const by = new Map<string, { got: number; of: number }>();
    for (const q of paper) {
      const v = scores[q.key];
      if (v === undefined || v === "" || !q.topic) continue;
      const t = by.get(q.topic) ?? { got: 0, of: 0 };
      t.got += Number(v) || 0;
      t.of += q.marks;
      by.set(q.topic, t);
    }
    return Array.from(by, ([topic, t]) => ({ topic, ...t, pct: t.of ? (t.got / t.of) * 100 : 0 }))
      .filter((t) => t.pct < 70)
      .sort((a, b) => a.pct - b.pct)
      .slice(0, 3);
  }, [paper, scores]);

  // a topic page asked for practice on this topic: build the paper as soon as the questions are loaded
  useEffect(() => {
    if (!start || !bank) return;
    const t = start;
    onStarted();
    // Never supplement a small selection with unrelated questions.
    const names = [t];
    setSel(names);
    setAllTopics(false);
    setChemPaper(null);
    if (pool.some(q => q.topic === t)) generate(names, 6);
    else { setPaper(null); setMeta(null); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [start, bank]);

  const patchTutor = (id: string, fn: (t: Tutor) => Tutor) =>
    setTutor((s) => ({ ...s, [id]: fn(s[id] ?? EMPTY_TUTOR) }));

  /** Sends the conversation so far to /api/chat and appends the tutor's reply. */
  const runTutor = async (q: NQ, msgs: TutorMsg[]) => {
    patchTutor(q.id, (t) => ({ ...t, msgs, loading: true, error: null }));
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: msgs.map(({ role, content }) => ({ role, content })),
          subject,
          year,
          marks: q.marks,
          images: [],
        }),
      });
      if (!(res.headers.get("content-type") ?? "").includes("application/json")) {
        patchTutor(q.id, (t) => ({ ...t, loading: false, error: `The server returned HTTP ${res.status}. Please try again.` }));
        return;
      }
      const r = await res.json();
      if (!r.ok || !r.data) {
        patchTutor(q.id, (t) => ({ ...t, loading: false, error: r.error?.message ?? `Server error (HTTP ${res.status}). Please try again.` }));
        return;
      }
      const reply: TutorMsg = { role: "assistant", content: tutorText(r.data as ReplyData) };
      patchTutor(q.id, (t) => ({ ...t, loading: false, msgs: [...msgs, reply] }));
    } catch (e) {
      patchTutor(q.id, (t) => ({
        ...t,
        loading: false,
        error: e instanceof TypeError ? "Network problem. Check your connection and try again." : "Something went wrong. Please try again.",
      }));
    }
  };

  const toggleTutor = (q: NQ, n: number) => {
    const t = tutor[q.id];
    if (t?.open) {
      patchTutor(q.id, (x) => ({ ...x, open: false }));
      return;
    }
    patchTutor(q.id, (x) => ({ ...x, open: true }));
    // cached: reopening an answered question is instant and sends nothing
    if (!t || t.msgs.length === 0) runTutor(q, [{ role: "user", content: buildExplainPrompt(q, n, year), hidden: true }]);
  };

  const askFollowUp = (q: NQ) => {
    const t = tutor[q.id];
    const text = t?.draft.trim();
    if (!t || !text || t.loading) return;
    runTutor(q, [...t.msgs, { role: "user", content: text }]);
    patchTutor(q.id, (x) => ({ ...x, draft: "" }));
  };

  if (!bank) {
    return (
      <div className="mx-auto max-w-3xl">
        <h1 className="text-xl font-semibold tracking-tight text-[color:var(--m-heading)]">Papers</h1>
        {bankFailed ? (
          <p role="alert" className="mt-3 text-[15px] text-[color:var(--m-error-text)]">
            Couldn&apos;t load the {subjectName} questions. Check your connection and reload the page.
          </p>
        ) : (
          <p role="status" className="m-loading mt-3 text-[15px]">
            Loading {subjectName} questions…
          </p>
        )}
      </div>
    );
  }
  if (bank.length === 0) {
    return (
      <div className="mx-auto flex min-h-full max-w-md flex-col justify-center">
        <div className="rounded-2xl border border-[color:var(--m-border)] bg-[color:var(--m-surface)] px-6 py-8 text-center">
          <h2 className="text-lg font-semibold text-[color:var(--m-heading)]">Papers</h2>
          <p className="mt-2 text-[15px] leading-relaxed text-[color:var(--m-muted)]">
            The {subjectName} question bank is being populated soon. Check back shortly.
          </p>
          <button
            onClick={onSwitchToBiology}
            className="mt-5 cursor-pointer rounded-lg border border-primary bg-primary px-4 py-2 text-sm font-medium text-white transition hover:brightness-90"
          >
            Switch to Biology
          </button>
        </div>
      </div>
    );
  }

  /** Clicking any Topic pill selects that topic and resets the paper filter. */
  const toggleTopic = (t: string) => {
    setChemPaper(null);
    const next = sel.includes(t) ? sel.filter((x) => x !== t) : [...sel, t];
    setSel(next);
    setAllTopics(next.length === 0);
  };

  /** "All Topics" clears both the topic selection and the paper filter. */
  const selectAllTopics = () => {
    setChemPaper(null);
    setAllTopics(true);
    setSel([]);
  };

  /** Clicking a Paper pill activates it and clears the topic filter; clicking it again returns to All Topics. */
  const togglePaper = (p: ChemPaper) => {
    if (chemPaper === p) {
      selectAllTopics();
      return;
    }
    setChemPaper(p);
    setSel([]);
    setAllTopics(false);
  };

  const generate = (only?: string | string[], n?: number) => {
    const onlyList = typeof only === "string" ? [only] : only;
    const p = buildPaper(onlyList ? pool.filter((q) => onlyList.includes(q.topic)) : filtered, n ?? count, subject);
    setPaper(p);
    requestAnimationFrame(() => {
      paperStart.current?.focus({ preventScroll: true });
      paperStart.current?.scrollIntoView({ block: "start" });
    });
    setMeta({
      subject,
      year,
      topics: onlyList ?? (activePaper || allTopics ? [] : sel),
      paper: activePaper,
      total: p.reduce((s, q) => s + q.marks, 0),
    });
    setShowModel({});
    setShowMS({});
    setScores({});
    setSaved(false);
    paperUid.current = uid();
    updateQuery({subject, year, sheet:paperUid.current, questions:p.map(q => q.id).join(","),
      topics:topicKeys(onlyList ?? sel), paper:onlyList ? null : activePaper?.slice(-1), count});
  };

  const setMark = (key: string, v: string) => {
    setScores((s) => ({ ...s, [key]: v }));
    setSaved(false);
  };

  const total = meta?.total ?? 0;
  const markedCount = paper ? paper.filter((q) => scores[q.key] !== undefined && scores[q.key] !== "").length : 0;
  const earned = paper ? paper.reduce((n, q) => n + (Number(scores[q.key]) || 0), 0) : 0;
  const pct = total > 0 ? (earned / total) * 100 : 0;
  const grade = meta ? gradeFor(meta.subject, pct) : "U";
  const minutes = Math.max(1, Math.round(total * (subject === "aqa-economics" && year === 13 ? 120/80 :
    subject === "aqa-physics" && year === 13 ? 120/85 : 1.2)));

  const practiseTopic = (t: string) => {
    setSel([t]);
    setAllTopics(false);
    setChemPaper(null);
    generate(t);
  };

  const savePaper = () => {
    if (!meta || markedCount === 0) return;
    onSavePaper({
      id: uid(),
      subject: meta.subject,
      topic: meta.paper ? `AQA 7405 ${meta.paper}` : meta.topics.length === 0 ? "All Topics" : meta.topics.join(", "),
      year: meta.year,
      score: earned,
      totalMarks: total,
      percentage: Math.round(pct * 10) / 10,
      grade,
      dateISO: new Date().toISOString(),
    });
    // each marked question is evidence for its topic; saving again replaces rather than double-counts
    recordEvidence(
      paper
        .filter((q) => scores[q.key] !== undefined && scores[q.key] !== "")
        .map((q) => ({ subject: meta.subject, topic: q.topic, src: "paper" as const, got: Number(scores[q.key]) || 0, max: q.marks, ref: `paper:${paperUid.current}:${q.key}` })),
    );
    setSaved(true);
  };

  return (
    <div className="m-page m-container space-y-6">
      <div className="space-y-5 print:hidden">
        <div>
          <h1 className="m-title">Papers</h1>
          <p className="mt-1 text-[15px] text-[color:var(--m-muted)]">
            {SUBJECT_LABEL[subject]} · {yearLabel(year)}
          </p>
        </div>

        <div className="m-paper-builder grid grid-cols-1 items-start gap-5">
          <section aria-label="Paper topics" className="min-w-0">
            <input type="search" className="m-search" value={topicQuery} onChange={(e) => setTopicQuery(e.target.value)}
              aria-label="Find a paper topic" placeholder="Find a topic by name or number" />
            <div className="m-paper-topics mt-3 grid gap-1 overflow-y-auto pr-1">
              <TopicCard on={allTopics && !activePaper} onClick={() => { selectAllTopics(); setTopicQuery(""); }} num="" name="All topics" wide />
              {visibleTopics.map((t) => {
                const m = /^([\d.]+)\s+(.*)$/.exec(t);
                return <TopicCard key={t} on={!activePaper && !allTopics && sel.includes(t)} onClick={() => toggleTopic(t)} num={m ? m[1] : "•"} name={m ? m[2] : t} />;
              })}
              {!visibleTopics.length && <p role="status" className="p-3 text-sm text-[color:var(--m-muted)]">No matching topics. Try another name or number.</p>}
            </div>
          </section>

          <section className="m-paper-options space-y-4 rounded-2xl bg-[color:var(--m-surface)] p-4 sm:p-5" aria-label="Paper options">
            <h2 className="m-section-title">Build a paper</h2>
            <p className="text-sm text-[color:var(--m-muted)]" role="status">
              {activePaper ?? (allTopics ? "All topics" : `${sel.length} ${sel.length === 1 ? "topic" : "topics"} selected`)}
              {" · "}{filtered.length} {filtered.length === 1 ? "question" : "questions"} available
            </p>
            {!filtered.length && !allTopics && (
              <p role="status" className="text-sm">No matching questions for {sel.join(", ")} in Year {year}. Choose another topic or select all topics.</p>
            )}
            {isChem && (
              <div className="mt-4">
                <Label>Or pick an AQA 7405 paper</Label>
                <div className="flex flex-wrap gap-2">
                  {CHEM_PAPERS.map((p) => (
                    <Pill key={p} on={activePaper === p} onClick={() => togglePaper(p)}>
                      {p}
                    </Pill>
                  ))}
                </div>
              </div>
            )}

            <div>
              <Label>Number of questions</Label>
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-1 rounded-lg border border-[color:var(--m-border)] bg-[color:var(--m-surface)]">
                  <button
                    onClick={() => setCount((c) => Math.max(1, c - 1))}
                    aria-label="Fewer questions"
                    className="size-10 rounded-lg text-[color:var(--m-muted)] transition hover:bg-[color:var(--m-track)] hover:text-[color:var(--m-text)]"
                  >
                    −
                  </button>
                  <span className="w-8 text-center text-sm font-medium text-[color:var(--m-text)]" aria-live="polite">
                    {count}
                  </span>
                  <button
                    onClick={() => setCount((c) => Math.min(20, c + 1))}
                    aria-label="More questions"
                    className="size-10 rounded-lg text-[color:var(--m-muted)] transition hover:bg-[color:var(--m-track)] hover:text-[color:var(--m-text)]"
                  >
                    +
                  </button>
                </div>
                <input
                  type="range"
                  min={1}
                  max={20}
                  value={count}
                  onChange={(e) => setCount(Number(e.target.value))}
                  aria-label="Number of questions"
                  className="min-w-24 flex-1 accent-primary"
                />
              </div>
            </div>

            {filtered.length > 0 && count > filtered.length && (
              <p className="text-sm text-[color:var(--m-muted)]">{filtered.length === 1 ? "This paper will contain one question." : `This paper will use all ${filtered.length} available questions.`}</p>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => generate()}
                disabled={filtered.length === 0}
                className="btn-chunk flex-1 whitespace-nowrap !text-sm disabled:cursor-not-allowed disabled:opacity-50"
              >
                {paper ? "New paper" : "Generate paper"}
              </button>
              {paper && (
                <button
                  onClick={() => window.print()}
                  className="cursor-pointer rounded-lg border border-[color:var(--m-border)] px-4 py-2 text-sm text-[color:var(--m-text)] transition hover:border-[color:var(--m-border-strong)]"
                >
                  Print / Save PDF
                </button>
              )}
            </div>
          </section>
        </div>
      </div>

      {paper && meta && (
        <div ref={paperStart} tabIndex={-1} role="region" aria-label="Generated paper" className="scroll-mt-5 outline-none print:hidden">
          <PaperTimer baseMinutes={minutes} extraPercent={settings.extraTime} resetKey={paperUid.current} />
        </div>
      )}

      {paper && meta && (
        <article className="paper m-paper mx-auto max-w-3xl rounded-sm border border-neutral-300 bg-white p-3 font-sans text-neutral-950 shadow-sm [color-scheme:light] sm:p-10">
          <header className="mb-6 flex flex-wrap items-end justify-between gap-3 border-b-2 border-black pb-3 font-sans">
            <div className="min-w-0">
              <h2 className="text-[17px] font-bold uppercase leading-snug text-neutral-950">{examTitle(meta.subject, meta.year)}</h2>
              <p className="mt-0.5 text-[13px] text-neutral-700">
                Custom Practice Paper ·{" "}
                {meta.paper
                  ? meta.paper
                  : meta.topics.length === 0
                    ? "All Topics"
                    : meta.topics.length <= 3
                      ? meta.topics.join(", ")
                      : "Selected Topics"}
              </p>
            </div>
            <div className="shrink-0 border border-black px-3 py-1.5 font-sans text-xs leading-relaxed text-neutral-950">
              <div>Total marks: {meta.total}</div>
              <div>Time allowed: {Math.round(minutes * (1 + settings.extraTime / 100))} minutes{settings.extraTime ? ` (incl. ${settings.extraTime}% extra)` : ""}</div>
            </div>
          </header>

          <div className="mb-6 flex flex-wrap justify-end gap-2 print:hidden">
            <button
              className={sheetBtn}
              onClick={() => setShowMS(Object.fromEntries(paper.map((q) => [q.key, true])))}
            >
              Reveal All Mark Schemes
            </button>
            <button
              className={sheetBtn}
              onClick={() => {
                setShowMS({});
                setShowModel({});
              }}
            >
              Hide All
            </button>
          </div>

          {paper.length < count && (
            <p className="mb-6 font-sans text-[13px] text-neutral-600 print:hidden">
              Only {paper.length} matching question{paper.length === 1 ? "" : "s"} available for this selection.
            </p>
          )}

          <ol className="space-y-9">
            {paper.map((q, i) => {
              const { stem, options, parts, endMarks } = layoutQuestion(q);
              const t = tutor[q.id];
              return (
                <li key={paperUid.current + q.key} className="m-q">
                  <div className="mb-1.5 font-sans text-[15.5px] font-bold text-neutral-950 flex items-center gap-1">
                    Q{i + 1}.
                    <ListenButton
                      microphone
                      className="inline-flex h-8 w-8 !min-h-8 items-center justify-center rounded-full text-neutral-500 hover:bg-neutral-100 hover:text-neutral-950 print:hidden"
                      subject={`question ${i + 1}`}
                      getText={() =>
                        [
                          `Question ${i + 1}. ${q.stem}`,
                          ...q.parts.map((p) => `${p.label ? `Part ${p.label}. ` : ""}${p.text}`),
                          showModel[q.key] ? `Model answer. ${q.model}` : "",
                          showMS[q.key] ? `Mark scheme. ${q.ms.join(" ")}` : "",
                        ]
                          .filter(Boolean)
                          .join("\n\n")
                      }
                    />
                  </div>
                  <div className="min-w-0">
                    {stem ? (
                      <PaperMd className="mb-3 pl-6" leading="!leading-relaxed">
                        {stem}
                      </PaperMd>
                    ) : parts.length === 0 && options.length === 0 ? (
                      <p className="pl-6 font-sans text-[15px] italic text-neutral-600">Question text unavailable.</p>
                    ) : null}

                    {q.diagram && <ExamDiagram id={q.diagram} />}

                    <Options options={options} className="pl-6" />

                    {parts.map((p, j) => (
                      <div key={j} className="mt-2.5 flex flex-wrap items-start justify-between gap-2 leading-relaxed sm:gap-4 sm:pl-6">
                        <span className="w-7 shrink-0 font-sans text-[15.25px] leading-relaxed text-neutral-950">{p.label}</span>
                        <div className="min-w-0 flex-1">
                          <PaperMd leading="!leading-relaxed">{p.text}</PaperMd>
                          <Options options={p.options} />
                        </div>
                        {p.marks > 0 && (
                          <span className="w-full shrink-0 self-end whitespace-nowrap text-right font-sans text-[15.25px] font-bold leading-relaxed text-neutral-950 sm:w-auto">
                            {markLabel(p.marks)}
                          </span>
                        )}
                      </div>
                    ))}

                    <Marks n={endMarks} />
                  </div>

                  <PaperAnswer sheet={stateKey} subject={subject} id={q.id} number={i+1} topic={q.topic}
                    onMark={value => setMark(q.key, value)} buttonClassName={questionBtn}>
                    <button
                      className={questionBtn}
                      aria-expanded={!!showMS[q.key]}
                      onClick={() => {
                        setShowMS((s) => ({ ...s, [q.key]: !s[q.key] }));
                        setShowModel((s) => ({ ...s, [q.key]: false }));
                      }}
                    >
                      {showMS[q.key] ? "Hide Mark Scheme" : "Show Mark Scheme"}
                    </button>
                    <button className={questionBtn} aria-expanded={!!t?.open} onClick={() => toggleTutor(q, i + 1)}>
                      Explain with AI
                    </button>
                    {q.marks > 0 && (
                      <label className="col-span-3 ml-auto flex items-center gap-1.5 font-sans text-[13px] text-neutral-700 print:hidden">
                        Mark:
                        <select
                          value={scores[q.key] ?? ""}
                          onChange={(e) => setMark(q.key, e.target.value)}
                          aria-label={`Your mark for question ${i + 1}`}
                          className="rounded border border-neutral-300 bg-white px-1.5 py-1 text-[13px] text-neutral-950 outline-none focus:border-primary"
                        >
                          <option value="">–</option>
                          {Array.from({ length: q.marks + 1 }, (_, k) => (
                            <option key={k} value={k}>
                              {k}
                            </option>
                          ))}
                        </select>
                        / {q.marks}
                      </label>
                    )}
                  </PaperAnswer>
                  <div className="mt-3 space-y-3 sm:pl-6">
                    {showMS[q.key] && (
                      <div>
                        <MarkSchemeTable number={i + 1} q={q} />
                        <button
                          className="font-sans text-[13px] text-neutral-700 underline underline-offset-4 hover:text-black print:hidden"
                          aria-expanded={!!showModel[q.key]}
                          onClick={() => setShowModel((s) => ({ ...s, [q.key]: !s[q.key] }))}
                        >
                          {showModel[q.key] ? "Hide Model Answer" : "Show Model Answer"}
                        </button>
                        {showModel[q.key] && (
                          <div className="rounded border border-neutral-300 bg-neutral-50 px-4 py-3">
                            <div className="mb-1 font-sans text-[11px] font-semibold uppercase tracking-wider text-neutral-600">
                              Model answer
                            </div>
                            {q.model ? (
                              <>{q.diagram === "sketch" && <ExamDiagram id="modulus" />}<ModelAnswer text={q.model} /></>
                            ) : (
                              <p className="font-sans text-[15px] italic text-neutral-600">No model answer available.</p>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {t?.open && (
                      <TutorDrawer
                        n={i + 1}
                        t={t}
                        onDraft={(v) => patchTutor(q.id, (x) => ({ ...x, draft: v }))}
                        onAsk={() => askFollowUp(q)}
                        onRetry={() => runTutor(q, t.msgs)}
                        onClose={() => patchTutor(q.id, (x) => ({ ...x, open: false }))}
                      />
                    )}
                  </div>
                </li>
              );
            })}
          </ol>

          <section className="mt-10 border-t-2 border-black pt-5 font-sans print:hidden">
            <div className="rounded-lg bg-[#111114] p-4 text-white">
              <div className="text-[12px] font-semibold uppercase tracking-wider text-neutral-400">Save paper score</div>
              <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-3">
                <div className="text-2xl font-semibold">
                  {earned} <span className="text-base font-normal text-neutral-400">/ {meta.total}</span>
                </div>
                <div className="text-[15px] text-neutral-200">{markedCount > 0 ? `${pct.toFixed(1)}%` : "—"}</div>
                <div className="flex items-center gap-2 text-[14px] text-neutral-200">
                  Predicted grade
                  {markedCount > 0 ? <GradePill grade={grade} className="min-w-[2.25rem] px-2.5 py-1 text-sm" /> : <span>—</span>}
                </div>
                <button
                  onClick={savePaper}
                  disabled={markedCount === 0 || saved}
                  className={`ml-auto cursor-pointer rounded-lg border px-4 py-2 text-sm font-medium transition disabled:cursor-not-allowed ${
                    saved
                      ? "border-emerald-400/70 bg-emerald-500/25 text-emerald-300"
                      : "border-primary bg-primary text-white hover:brightness-90 disabled:border-white/10 disabled:bg-white/10 disabled:text-neutral-500"
                  }`}
                >
                  {saved ? "Saved!" : "Save Score to Tracker"}
                </button>
              </div>
              <p className="mt-3 text-[12px] leading-relaxed text-neutral-400">
                {markedCount} of {paper.length} questions marked. Choose a mark under each question as you check its mark scheme. Your
                percentage is compared with the June 2026 {SUBJECT_LABEL[meta.subject]} grade boundaries. This is an indicative estimate
                only, because a practice paper is not a real exam.
              </p>
            </div>

            {markedCount > 0 && (
              <div className="mt-6" aria-live="polite">
                <h2 className="text-lg font-semibold text-neutral-950">What to revise next</h2>
                {weak.length === 0 ? (
                  <p className="mt-1 text-[15px] leading-relaxed text-neutral-700">
                    {markedCount < paper.length
                      ? `Mark the other ${paper.length - markedCount} question${paper.length - markedCount === 1 ? "" : "s"} to see which topics need work.`
                      : "Every topic is at 70% or better. Try a new paper to keep it fresh, or pick a harder mix of topics."}
                  </p>
                ) : (
                  <>
                    <p className="mt-1 text-[15px] leading-relaxed text-neutral-700">These topics lost you the most marks. Start at the top.</p>
                    <ul className="mt-2 divide-y divide-neutral-300 border-y border-neutral-300">
                      {weak.map((w) => (
                        <li key={w.topic} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                          <div className="min-w-0 flex-1">
                            <div className="text-[15px] font-semibold leading-snug text-neutral-950">{w.topic}</div>
                            <div className="text-[13px] tabular-nums text-neutral-700">
                              {w.got} of {w.of} marks · {Math.round(w.pct)}%
                            </div>
                          </div>
                          <button onClick={() => onOpenTopic(w.topic)} className={sheetBtn}>
                            Notes and steps
                          </button>
                          <button onClick={() => onRevise(w.topic)} className={sheetBtn}>
                            Ask the tutor
                          </button>
                          <button onClick={() => practiseTopic(w.topic)} className={sheetBtn}>
                            Practise this topic
                          </button>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
            )}
          </section>
        </article>
      )}
    </div>
  );
}

export default function Page() {
  return <Suspense fallback={<LoadingApp />}><StudyApp /></Suspense>;
}

function LoadingApp() {
  const path = usePathname();
  return (
    <>
      <Overview path={path} />
      <div role="status" data-nosnippet="" className="opening grid min-h-dvh place-items-center bg-[color:var(--m-canvas)] text-[color:var(--m-text)]">Opening Mobic…</div>
    </>
  );
}

function StudyApp() {
  const path = usePathname();
  const query = useSearchParams();
  const route = parseRoute(path, query);
  const [defaultSubject, setSubject] = useState<Subject>("aqa-biology");
  const subject = route.subject ?? defaultSubject;
  const [courses, setCourses] = useState<Course[]>([]);
  const topicId = route.topic && getTopic(subject, route.topic) ? route.topic : null;
  const topicFrom = query.get("from") === "notes" ? "notes" : "progress";
  const gameTopic = isContentGame(route.view) ? topicId : null;
  const view = route.view === "topic" && !topicId ? topicFrom : route.view;
  // Back and Forward restore the destination's local game snapshot and controls.
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const changed = () => { setRevision(n => n+1); setNav(false); setHistSheet(false); };
    window.addEventListener("popstate", changed);
    return () => window.removeEventListener("popstate", changed);
  }, []);
  const screenKey = subject + ":" + revision;
  const [practiceLaunch, setPracticeLaunch] = useState<PracticeLaunch | null>(null); // a topic page asked for a practice test
  const [examStart, setExamStart] = useState<string | null>(null); // topic name to practise when the paper builder opens
  const [focus, setFocus] = useState<{ id: string; name: string; why: string } | null>(null);
  const year: Year = route.year ?? courses.find((c) => c.subject === subject)?.year ?? 13;

  const [selectedMarks, setMarks] = useState(0);
  const [starters, setStarters] = useState<string[]>([]);
  const [shuffle, setShuffle] = useState(0);
  const [appearance, setAppearance] = useState<Appearance>(DEFAULT_APPEARANCE);
  const markOptions = subject === "aqa-economics" ? (year === 12 ? [0, 1, 3, 4, 10, 25] : [0, 1, 2, 4, 9, 10, 15, 25]) : [0, 1, 2, 3, 4, 5, 6];
  const marks = markOptions.includes(selectedMarks) ? selectedMarks : 0;
  const [sys, setSys] = useState({ dark: false, moreContrast: false, reduceMotion: false });
  const resolved: ResolvedTheme = resolveTheme(appearance.theme, sys.dark, sys.moreContrast);
  const reduceMotion = appearance.motion === "reduce" || (appearance.motion === "system" && sys.reduceMotion);
  const changeAppearance = (patch: Partial<Appearance>) => setAppearance((a) => ({ ...a, ...patch }));
  // Text zoom shrinks the layout's usable width, so on small screens it is capped: the page is built to work down to 320px wide.
  const [viewW, setViewW] = useState(1440);
  useEffect(() => {
    const on = () => setViewW(window.innerWidth);
    on();
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  // Never let the effective width drop below the narrowest width of the layout tier the device is in.
  const minEffective = viewW >= 768 ? 768 : viewW >= 640 ? 640 : 320;
  const zoom = Math.max(1, Math.min(TEXT_ZOOM[appearance.textSize], viewW / minEffective));
  const narrow = viewW / zoom < 380;
  const settingsOpen = route.panel === "settings";
  const coursesOpen = route.panel === "courses";
  const tourOpen = route.panel === "tour";
  const historyOpen: HistoryFilter | null = route.panel === "history" ? courseId(query.get("historySubject")) ?? "all" : null;
  const panel = (next: string | null, extra: Params = {}) => {
    if (!next && ["/settings","/courses","/tour","/history"].includes(path)) navigate(pageUrl("home",subject,year));
    else updateQuery({panel:next,historySubject:null,...extra});
  };
  const setSettingsOpen = (open: boolean) => panel(open ? "settings" : null);
  const setCoursesOpen = (open: boolean) => panel(open ? "courses" : null);
  const setTourOpen = (open: boolean) => panel(open ? "tour" : null);
  const setHistoryOpen = (filter: HistoryFilter | null) => panel(filter ? "history" : null,{historySubject:filter});
  const [showWelcome, setShowWelcome] = useState(false);

  const [pending, setPending] = useState(0); // photos still being compressed
  const [msgs, setMsgs] = useState<UIMsg[]>([]);
  const [input, setInput] = useState("");
  const [imgs, setImgs] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingId, setLoadingId] = useState<string | null>(null); // which chat the pending request belongs to
  const [error, setError] = useState<string | null>(null);
  const [retryable, setRetryable] = useState(true); // false for errors a retry can't fix (e.g. the tutor isn't set up)
  /** Show a failed send in plain language; `retry` says whether "Try again" can help. */
  const failSend = (text: string, retry: boolean) => {
    setError(text);
    setRetryable(retry);
  };
  const [deleted, setDeleted] = useState<{ chat: SavedChat; index: number; wasActive: boolean } | null>(null);
  const undoTimer = useRef<number | null>(null);
  const [papers, setPapers] = useState<PaperRecord[]>([]);
  const [chats, setChats] = useState<SavedChat[]>([]);
  const [activeId, setActiveIdState] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [nav, setNav] = useState(false);
  const [sidebarHidden, setSidebarHidden] = useState(false);
  const closeMenu = useRef<HTMLButtonElement>(null);
  const moreButton = useRef<HTMLButtonElement>(null);
  const mobile = viewW < 768;
  const sidebarOpen = mobile ? nav : !sidebarHidden;
  const dismissMenu = () => {
    setNav(false);
    requestAnimationFrame(() => moreButton.current?.focus());
  };
  useEffect(() => {
    try {
      setSidebarHidden(localStorage.getItem("mobic.sidebar.hidden") === "true");
    } catch { /* Storage is optional. */ }
  }, []);
  const toggleSidebar = () => {
    setSidebarHidden(!sidebarHidden);
    try {
      localStorage.setItem("mobic.sidebar.hidden", String(!sidebarHidden));
    } catch { /* Still works for this visit. */ }
  };
  const [historyHidden, setHistoryHidden] = useState(true);
  const [histSheet, setHistSheet] = useState(false);
  /** True while the on-screen keyboard is up (touch screens). The app then fits the space above the keyboard, so the composer rides on top of it. */
  const [kbd, setKbd] = useState(false);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const touch = window.matchMedia("(pointer: coarse)");
    const root = document.documentElement.style;
    const sync = () => {
      const open = touch.matches && window.innerHeight - vv.height > 120;
      setKbd(open);
      if (open) {
        root.setProperty("--vv-h", `${vv.height}px`);
        root.setProperty("--vv-top", `${vv.offsetTop}px`);
        // iOS scrolls the page to reveal the field; the app is pinned to the visible area instead
        if (window.scrollY) window.scrollTo(0, 0);
      } else {
        root.removeProperty("--vv-h");
        root.removeProperty("--vv-top");
      }
    };
    vv.addEventListener("resize", sync);
    vv.addEventListener("scroll", sync);
    sync();
    return () => {
      vv.removeEventListener("resize", sync);
      vv.removeEventListener("scroll", sync);
      root.removeProperty("--vv-h");
      root.removeProperty("--vv-top");
    };
  }, []);
  useEffect(() => {
    if (viewW >= 1024) setHistSheet(false);
  }, [viewW]);
  useEffect(() => {
    if (!histSheet) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setHistSheet(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [histSheet]);
  const [studentName, setStudentName] = useState("");
  const [greeting, setGreeting] = useState("Hello");
  useEffect(() => {
    const h = new Date().getHours();
    setGreeting(h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening");
    try { setStudentName(localStorage.getItem(NAME_KEY) ?? ""); } catch {}
  }, [showWelcome]);
  const fileRef = useRef<HTMLInputElement>(null);
  const activeRef = useRef<string | null>(null);
  const draftRef = useRef(0); // bumps when the draft is cleared, so late photos are dropped
  const scrollRef = useRef<HTMLDivElement>(null);
  const hasContent = !!input.trim() || imgs.length > 0;

  const setActive = (id: string | null) => {
    activeRef.current = id;
    setActiveIdState(id);
  };

  // Keep the actual destination in the address bar throughout onboarding.
  // It survives refresh and cannot be redirected to another origin.
  const deepLink = path !== "/" || query.has("view") || query.has("room") || query.has("subject") || query.has("panel") || query.has("host") || query.has("mode");
  // Load everything from localStorage after mount (SSR-safe).
  useEffect(() => {
    try {
      const p = JSON.parse(localStorage.getItem(PAPERS_KEY) ?? "[]");
      if (Array.isArray(p)) {
        // drop corrupt entries so the sidebar can never crash or divide by zero
        setPapers(
          p.filter(
            (x) =>
              x &&
              typeof x.id === "string" &&
              SUBJECTS.some((s) => s.id === x.subject) &&
              typeof x.dateISO === "string" &&
              typeof x.grade === "string" &&
              Number.isFinite(x.score) &&
              Number.isFinite(x.totalMarks) &&
              x.totalMarks > 0 &&
              Number.isFinite(x.percentage),
          ),
        );
      }
    } catch {}
    try {
      const c = JSON.parse(localStorage.getItem(CHATS_KEY) ?? "[]");
      if (Array.isArray(c))
        setChats(
          c
            .filter((x) => x && SUBJECTS.some(s => s.id === x.subject) && typeof x.id === "string" && Array.isArray(x.messages))
            .sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0)),
        );
    } catch {}
    let legacyTheme: unknown;
    let savedSubject: unknown;
    let savedYear: unknown;
    try {
      const s = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "null");
      if (s) {
        savedSubject = s.subject;
        savedYear = s.year;
        legacyTheme = s.theme;
        if (typeof s.marks === "number" && s.marks >= 0 && s.marks <= 25) setMarks(s.marks);
      }
    } catch {}
    // Courses: the subjects this student studies and their year in each. Students who used the app before this existed
    // are given a starting list from their saved subject, papers and chats; brand-new students are asked.
    try {
      const valid = SUBJECTS.map((x) => x.id);
      let list = readCourses(valid);
      if (list === null) {
        const read = (key: string) => {
          try {
            const v = JSON.parse(localStorage.getItem(key) ?? "[]");
            return Array.isArray(v) ? v : [];
          } catch {
            return [];
          }
        };
        list = seedFromHistory({ savedSubject, savedYear, papers: read(PAPERS_KEY), chats: read(CHATS_KEY), valid });
      }
      setCourses(list);
      const wanted = valid.includes(savedSubject as Subject) ? (savedSubject as Subject) : undefined;
      if (list.length) setSubject(wanted && list.some((c) => c.subject === wanted) ? wanted : list[0].subject);
    } catch {}
    setAppearance(loadAppearance(legacyTheme));
    setSys(systemPrefs());
    try {
      setShowWelcome(localStorage.getItem(NAME_KEY) === null);
    } catch { setShowWelcome(true); }
    setReady(true);
  }, []);
  useEffect(() => {
    if (!ready) return;
    try {
      saveHistory(PAPERS_KEY, papers.slice(0, MAX_PAPERS));
    } catch {}
  }, [papers, ready]);
  useEffect(() => {
    if (ready) persistChats(chats);
  }, [chats, ready]);
  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify({ subject, marks }));
    } catch {}
  }, [subject, marks, ready]);
  useEffect(() => {
    if (ready && courses.length) writeCourses(courses);
  }, [courses, ready]);
  // A new student chooses their courses straight after the welcome screen.
  useEffect(() => {
    if (ready && !showWelcome && !courses.length && view === "home" && !route.panel) setCoursesOpen(true);
  }, [ready, showWelcome, courses.length, view, route.panel]);
  // Looks and accessibility settings: remembered on this device, mirrored onto <html> for plain CSS and the games.
  useEffect(() => {
    if (ready) saveAppearance(appearance);
  }, [appearance, ready]);
  useEffect(() => {
    if (ready) applyToDocument(appearance, resolved, reduceMotion);
  }, [ready, appearance, resolved, reduceMotion]);
  // "Auto" follows the device, live.
  useEffect(() => {
    const queries = ["(prefers-color-scheme: dark)", "(prefers-contrast: more)", "(prefers-reduced-motion: reduce)"].map((q) => window.matchMedia(q));
    const update = () => setSys(systemPrefs());
    queries.forEach((q) => q.addEventListener("change", update));
    return () => queries.forEach((q) => q.removeEventListener("change", update));
  }, []);
  // Sampled after mount only, so server and client render the same HTML (no hydration mismatch).
  useEffect(() => {
    if (!ready) return;
    const prompts = subject === "aqa-economics" && year === 12
      ? starterPrompts(subject).filter(p => !/15 mark|comparative advantage|minimum wage|competition policy|perfect competition/i.test(p))
      : starterPrompts(subject);
    setStarters((prev) => samplePrompts(prompts, prev));
  }, [subject, year, shuffle, ready]);
  // Do not leave the main screen inert if a phone is rotated with the drawer open.
  useEffect(() => {
    if (!nav) return;
    if (!mobile) {
      setNav(false);
      return;
    }
    closeMenu.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector("dialog[open]")) dismissMenu();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [nav, mobile]);
  useEffect(() => {
    if (view !== "chat") return;
    const last = msgs[msgs.length - 1];
    if (!last) {
      scrollRef.current?.scrollTo({ top: 0 });
      return;
    }
    if (last.role === "user") {
      // just sent: bring the question and loading dots into view
      const scroller = scrollRef.current;
      scroller?.scrollTo({ top: scroller.scrollHeight, behavior: reduceMotion ? "instant" : "smooth" });
    } else {
      // reply arrived (or chat opened): stop at the START of the answer
      document.getElementById(`msg-${last.id}`)?.scrollIntoView({ behavior: reduceMotion ? "instant" : "smooth", block: "start" });
    }
  }, [msgs, view, reduceMotion]);

  /** Average percentage of the saved practice papers for each subject. */
  const paperStats = useMemo(
    () =>
      SUBJECTS.map((s) => {
        const e = papers.filter((p) => p.subject === s.id);
        const avg = e.length ? e.reduce((a, b) => a + b.percentage, 0) / e.length : 0;
        return { ...s, n: e.length, avg, grade: e.length ? gradeFor(s.id, avg) : "" };
      }),
    [papers],
  );

  /** Paper averages for the courses the student has added (history for removed courses is kept, just not shown here). */
  const courseStats = useMemo(() => courses.map((c) => paperStats.find((s) => s.id === c.subject)!).filter(Boolean), [courses, paperStats]);

  const saveChat = (id: string, messages: UIMsg[], subj: Subject, completing = false) =>
    setChats((prev) => {
      const old = prev.find((c) => c.id === id);
      if (completing && !old) return prev; // Deleted while waiting for the tutor.
      const chat: SavedChat = {
        id,
        title: old?.title ?? titleFrom(messages),
        subject: subj,
        messages: stripImages(messages),
        createdAt: old?.createdAt ?? Date.now(),
        updatedAt: Date.now(),
      };
      return [chat, ...prev.filter((c) => c.id !== id)].slice(0, MAX_CHATS);
    });

  /** File picker, paste and drop all come through here: every photo is compressed BEFORE it is stored. */
  const addFiles = (files: File[]) => {
    const images = files.filter((f) => f.type.startsWith("image/"));
    if (images.length < files.length) setError("Only image files can be attached.");
    const batch = images.slice(0, Math.max(0, MAX_IMAGES - imgs.length - pending));
    if (!batch.length) return;
    const draft = draftRef.current;
    setPending((n) => n + batch.length);
    Promise.allSettled(batch.map(compressImage)).then((results) => {
      setPending((n) => n - batch.length);
      if (draft !== draftRef.current) return;
      const done = results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
      setImgs((p) => [...p, ...done].slice(0, MAX_IMAGES));
      if (done.length < batch.length) setError("Couldn't read that image. Try a JPG or PNG, or take a screenshot.");
    });
  };

  const onPaste = (e: ClipboardEvent) => {
    if (view !== "chat") return;
    const f = Array.from(e.clipboardData.items)
      .filter((i) => i.type.startsWith("image/"))
      .map((i) => i.getAsFile())
      .filter((x): x is File => !!x);
    if (f.length) {
      e.preventDefault();
      addFiles(f);
    }
  };

  const onDragOver = (e: DragEvent) => {
    if (view === "chat" && Array.from(e.dataTransfer.types).includes("Files")) e.preventDefault();
  };

  const onDrop = (e: DragEvent) => {
    if (view !== "chat" || !e.dataTransfer.files.length) return;
    e.preventDefault();
    addFiles(Array.from(e.dataTransfer.files));
  };

  const reset = () => {
    draftRef.current++;
    setMsgs([]);
    setInput("");
    setImgs([]);
    setError(null);
    setActive(null);
    setShuffle((n) => n + 1);
  };

  const goView = (v: View, extra: Params = {}, target = subject) => {
    const selectedYear = target === subject ? year : courses.find(c => c.subject === target)?.year ?? 13;
    navigate(pageUrl(v, target, selectedYear, { chat: v === "chat" ? activeRef.current : null, ...extra }));
    setNav(false);
    if (nav) requestAnimationFrame(() => document.getElementById("main")?.focus({ preventScroll: true }));
    if (v === "home" || v === "exam" || v === "practice" || v === "progress" || v === "notes" || v === "topic" || v === "games" || v === "leaderboard" || isContentGame(v) || v === "blitz" || v === "chess" || v === "flashcards" || v === "practicals")
      scrollRef.current?.scrollTo({ top: 0 });
  };

  /** Open a topic's page (results, next steps, notes, key terms). */
  const openTopic = (id: string, from: "progress" | "notes", target = subject) => {
    goView("topic", { topic: id, from }, target);
  };
  /** Do one of the suggested steps for a topic. */
  const runStep = (kind: string, id: string) => {
    const t = getTopic(subject, id);
    if (!t) return;
    if (kind === "practise") {
      setPracticeLaunch({ topicIds: [id] });
      goView("practice", {topic:id});
    } else if (kind === "tutor") {
      goView("chat");
      send(`I want to revise "${t.name}". Teach me the key ideas I need, then ask me one exam-style question on it.`);
    } else if (kind !== "notes") {
      goView(kind as View, {topic:id, from:topicFrom});
    }
  };
  const progressActions = {
    onOpenTopic: (id: string) => openTopic(id, "progress"),
    onStep: runStep,
    onGo: (v: "exam" | "games" | "chat" | "practice") => goView(v),
    onAsk: (prompt: string) => {
      goView("chat");
      send(prompt);
    },
    onHistory: () => openHistory(subject),
  };

  /** An empty chat. Subject, year and theme are kept. */
  const newChat = () => {
    reset();
    goView("chat");
  };
  /** Focus the composer once the chat view has rendered. */
  const focusComposer = () => window.setTimeout(() => document.querySelector<HTMLTextAreaElement>("#composer")?.focus(), 60);
  /** A suggested question in an empty chat starts a new conversation. */
  const startWith = (q: string) => {
    reset();
    goView("chat");
    send(q, []);
  };

  const pick = (s: Subject) => {
    if (s === subject) return;
    setSubject(s);
    reset();
    goView(view === "topic" ? topicFrom : view, {}, s);
  };

  /** Called by the courses menu. If the active course was removed (or this is the first one added), switch to a course that exists. */
  const changeCourses = (next: Course[]) => {
    setCourses(next);
    const course = next.find(c => c.subject === subject) ?? next[0];
    if (!course) return;
    setSubject(course.subject);
    if (course.subject !== subject || year !== course.year) {
      reset();
      navigate(pageUrl(view === "topic" ? topicFrom : view, course.subject, course.year), true);
    }
  };

  const openChat = (c: SavedChat) => {
    draftRef.current++;
    goView("chat", {chat:c.id}, c.subject);
    setSubject(c.subject);
    setMsgs(c.messages);
    setInput("");
    setImgs([]);
    setError(null);
    setActive(c.id);
    setNav(false);
    setHistSheet(false);
  };

  const openById = (id: string) => {
    const c = chats.find((x) => x.id === id);
    if (c) openChat(c);
  };

  /** Deleting is one click and can be undone for a few seconds (no confirm dialog). */
  const deleteChat = (id: string) => {
    const index = chats.findIndex((c) => c.id === id);
    if (index < 0) return;
    const wasActive = activeRef.current === id;
    setDeleted({ chat: chats[index], index, wasActive });
    setChats((p) => p.filter((c) => c.id !== id));
    if (wasActive) { reset(); updateQuery({chat:null}, true); }
    if (undoTimer.current !== null) window.clearTimeout(undoTimer.current);
    undoTimer.current = window.setTimeout(() => setDeleted(null), 6000);
  };
  const undoDelete = () => {
    if (!deleted) return;
    const { chat, index, wasActive } = deleted;
    setChats((p) => (p.some((c) => c.id === chat.id) ? p : [...p.slice(0, index), chat, ...p.slice(index)]));
    if (wasActive) openChat(chat);
    setDeleted(null);
    if (undoTimer.current !== null) window.clearTimeout(undoTimer.current);
  };

  const openHistory = (f: HistoryFilter) => {
    setNav(false);
    setHistoryOpen(f);
  };

  const send = async (override?: string, base?: UIMsg[], original?: UIMsg) => {
    const chip = override !== undefined;
    const im = original?.images ?? (chip ? [] : imgs);
    const q = (override ?? input).trim();
    if (loading || (!chip && pending > 0) || (!q && !im.length)) return;
    if (needsSupport(q)) {
      setError(supportMessage);
      setRetryable(false);
      if (!chip) { setInput(""); setImgs([]); }
      return;
    }
    const text = q || IMAGE_ONLY_PROMPT;
    const user: UIMsg = original ?? { id: uid(), role: "user", content: text, images: im, marks, createdAt: Date.now() };
    const next = [...(base ?? msgs), user];
    const chatId = activeRef.current ?? uid();
    const subj = subject;
    setActive(chatId);
    updateQuery({chat: chatId}, true);
    // Keep the old response (and any unsent draft) until its replacement succeeds.
    if (!original) {
      setMsgs(next);
      saveChat(chatId, next, subj);
    }
    if (!chip) {
      setInput("");
      setImgs([]);
    }
    setError(null);
    setLoading(true);
    setLoadingId(chatId);

    const ctx = `[Context: ${year === 12 ? "Year 12 (AS) student, keep to AS content." : "Year 13 student, full A-Level content allowed."}]\n`;
    // Past turns are text only: photos are sent once, with the message they belong to.
    const payload = next.map((m, i) => ({ role: m.role, content: i === next.length - 1 ? ctx + m.content : m.content }));

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: payload,
          subject: subj,
          year,
          marks: user.marks ?? marks,
          images: im.map(toInline).filter(Boolean),
        }),
      });
      // Platform errors (for example Vercel's 413 for an oversized request) are not JSON: show the real status.
      if (!(res.headers.get("content-type") ?? "").includes("application/json")) {
        if (activeRef.current === chatId)
          failSend(
            res.status === 413 ? "Your photos are too large to send. Remove one and try again." : "The tutor couldn't answer just now. Try again in a moment.",
            res.status === 413 || res.status === 429 || res.status >= 500,
          );
        return;
      }
      const r = await res.json();
      if (!r.ok || !r.data) {
        if (activeRef.current === chatId) {
          const f = friendlyChatError(r.error?.code, r.error?.message);
          failSend(f.text, f.retry);
        }
        return;
      }
      const d = r.data;
      // normalise so the UI never meets a missing array
      d.markScheme = Array.isArray(d.markScheme) ? d.markScheme : [];
      d.examinerTraps = Array.isArray(d.examinerTraps) ? d.examinerTraps : [];
      d.nextSteps = Array.isArray(d.nextSteps) ? d.nextSteps : [];
      const reply: UIMsg = {
        id: uid(),
        role: "assistant",
        // sent back as history, so follow-ups can see the question, mark scheme and working
        content: [d.specTag, d.summary, d.explanation, ...d.markScheme, d.working].filter(Boolean).join("\n").slice(0, 6000),
        data: d,
        model: r.model,
        createdAt: Date.now(),
      };
      if (!original && typeof d.score === "number" && typeof d.maxMarks === "number" && d.maxMarks > 0)
        recordEvidence({ subject: subj, topic: d.specTag, text: `${text} ${d.explanation ?? ""}`, src: "tutor", got: d.score, max: d.maxMarks, ref: `tutor:${reply.id}` });
      const final = [...stripImages(next), reply];
      saveChat(chatId, final, subj, true);
      if (activeRef.current === chatId) setMsgs(final);
    } catch (e) {
      if (activeRef.current === chatId)
        failSend(e instanceof TypeError ? "You seem to be offline. Check your connection and try again." : "Something went wrong. Try again in a moment.", true);
    } finally {
      setLoading(false);
      setLoadingId(null);
    }
  };

  // Photos are intentionally stripped from saved history. Never silently
  // regenerate a photo question without its attachment.
  const question = msgs[msgs.length - 2];
  const regenerate = question?.role === "user" && (question.images?.length ||
    (!question.hadImage && question.content !== IMAGE_ONLY_PROMPT))
    ? () => send(question.content, msgs.slice(0, -2), question)
    : undefined;

  const showLoading = loading && loadingId === activeId;

  /** After a failed reply: resend the last question. Photos can't be re-sent from here, so they go back in the box instead. */
  const retry = () => {
    const last = msgs[msgs.length - 1];
    if (!last || last.role !== "user") return;
    const base = msgs.slice(0, -1);
    if (last.images?.length) {
      setMsgs(base);
      saveChat(activeRef.current ?? uid(), base, subject);
      setImgs(last.images);
      setInput(last.content === IMAGE_ONLY_PROMPT ? "" : last.content);
      setError(null);
      return;
    }
    send(last.content, base);
  };
  /** The last question got no reply: its error is shown under that question, not by the composer. */
  const sendFailed = error !== supportMessage && !!error && !loading && msgs.length > 0 && msgs[msgs.length - 1].role === "user";
  const canRetry = sendFailed && retryable;
  /** Something modal is on top: everything behind it must leave the tab order and the accessibility tree. */
  const gameOpen = view === "blitz" || view === "chess" || isContentGame(view);
  const covered = histSheet || gameOpen || settingsOpen || coursesOpen || !!historyOpen || showWelcome || tourOpen;

  /** Remember what had focus before a modal opened, and give it back when the modal closes (WCAG 2.4.3). */
  const lastFocus = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const onIn = (e: FocusEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && !t.closest("[role=dialog],[data-focus],[data-mobic-welcome]")) lastFocus.current = t;
    };
    document.addEventListener("focusin", onIn);
    return () => document.removeEventListener("focusin", onIn);
  }, []);
  const wasCovered = useRef(false);
  useEffect(() => {
    if (wasCovered.current && !covered) {
      const el = lastFocus.current;
      if (el?.isConnected) requestAnimationFrame(() => {
        if (el.closest("[inert]")) moreButton.current?.focus();
        else el.focus();
      });
    }
    wasCovered.current = covered;
  }, [covered]);

  /** Consecutive days (ending today or yesterday) with a saved paper, chat, or any marked practice or game result. */
  const [evDays, setEvDays] = useState<string[]>([]);
  useEffect(() => {
    if (!ready) return;
    const out = new Set<string>();
    for (const c of courses) for (const e of readEvidence(c.subject)) out.add(new Date(e.t).toDateString());
    setEvDays([...out]);
  }, [ready, courses, view, papers, chats]);
  const streak = useMemo(() => {
    const day = (t: number) => new Date(t).toDateString();
    const days = new Set<string>([...evDays, ...papers.map((r) => day(new Date(r.dateISO).getTime())), ...chats.map((c) => day(c.updatedAt))]);
    const d = new Date();
    if (!days.has(d.toDateString())) d.setDate(d.getDate() - 1);
    let n = 0;
    while (days.has(d.toDateString())) {
      n++;
      d.setDate(d.getDate() - 1);
    }
    return n;
  }, [papers, chats, evDays]);

  // the one topic worth the student's time today, for the dashboard (read from this device after load)
  useEffect(() => {
    if (!ready) return;
    const ev = readEvidence(subject);
    if (!ev.length) return setFocus(null);
    const top = rank(computeStrengths(subject, year, ev, readRatings())).find((x) => x.state !== "strong" || x.due);
    setFocus(top ? { id: top.topic.id, name: top.topic.name, why: whyTopic(top) } : null);
  }, [ready, subject, year, view, papers, chats]);


  const linkedChat = query.get("chat");
  const previousSubject = useRef(subject);
  useEffect(() => {
    if (!ready || showWelcome) return;
    if (previousSubject.current !== subject) {
      previousSubject.current = subject;
      reset();
    }
    if (view !== "chat" || activeRef.current === linkedChat) return;
    const saved = chats.find(c => c.subject === subject && c.id === linkedChat);
    reset();
    if (saved) { setMsgs(saved.messages); setActive(saved.id); }
    // Only navigate to a conversation on a route change, never overwrite a streaming reply.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, showWelcome, linkedChat, view, subject]);
  if (!ready) return <LoadingApp />;
  if (showWelcome) return (
    <Onboarding
      options={SUBJECT_CARDS.map(c => ({ id:c.id, name:c.name, code:c.code, colour:SUBJECT_THEME[c.id].ring }) as OnboardingOption)}
      destination={deepLink ? (route.room || view === "chess" ? "chess" : "study") : undefined}
      initialCourses={courses.length ? courses : route.subject ? [{subject,year}] : []}
      onDone={({ name, courses: chosen, start }) => {
        try { localStorage.setItem(NAME_KEY, name); } catch {}
        setStudentName(name);
        setShowWelcome(false);
        const first = chosen[0];
        if (first) {
          setCourses(chosen);
          writeCourses(chosen);
          setSubject(first.subject);
        }
        if (deepLink) return;
        if (first && start !== "home") navigate(pageUrl(start, first.subject, first.year), true);
        if (start === "chat") focusComposer();
      }}
    />
  );

  const chatSuggestions = (
    <section aria-labelledby="ask-h-chat">
      <div className="mb-1 flex items-center justify-between">
        <h2 id="ask-h-chat" className="text-sm font-medium text-[color:var(--m-muted)]">Try asking</h2>
        <button onClick={() => setShuffle((n) => n + 1)} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-xs font-medium text-[color:var(--m-muted)] transition hover:bg-[color:var(--m-track)]">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M21 12a9 9 0 1 1-2.6-6.4M21 3v6h-6"/></svg>
          Shuffle
        </button>
      </div>
      <ul className="divide-y divide-[color:var(--m-divider)]">
        {starters.slice(0, 4).map((q) => (
          <li key={q}>
            <button disabled={loading} onClick={() => startWith(q)} className="group flex w-full items-center gap-4 py-3 text-left text-sm leading-relaxed text-[color:var(--m-text)] transition hover:text-[color:var(--m-accent-text)] disabled:opacity-40">
              <span className="min-w-0 flex-1">{q}</span>
              <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-[color:var(--m-muted)] group-hover:text-[color:var(--m-accent-text)]">
                <path d="M6 18 18 6M6 6h12v12" />
              </svg>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );

  const sidebar = (
    <aside
      id="main-sidebar"
      aria-label="Site navigation"
      inert={covered || !sidebarOpen}
      className={`m-sidebar fixed inset-y-0 left-0 z-40 flex shrink-0 flex-col border-r border-[color:var(--m-divider)] bg-[color:var(--m-sidebar)] pb-[var(--sab)] pl-[var(--sal)] pt-[var(--sat)] md:static md:translate-x-0 print:hidden ${nav ? "translate-x-0" : "-translate-x-full"}`}
      data-collapsed={sidebarHidden}
    >
      <div className="flex h-14 shrink-0 items-center justify-between px-4">
        <button onClick={() => goView("home")} className="group flex min-h-11 items-center gap-2 text-left" aria-label="Mobic AI home">
          <Brand />
        </button>
        <button ref={closeMenu} type="button" aria-label="Close navigation" onClick={dismissMenu} className="m-icon-button md:hidden">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6 6 18"/></svg>
        </button>
      </div>

      {/* Chat history lives on the Chat screen, so this is just the links. On a very short window they scroll here, under the logo and above Settings. */}
      <div tabIndex={0} role="region" aria-label="Menu" className="m-sidebar-menu min-h-0 flex-1 overflow-y-auto overscroll-contain">
      <nav aria-label="Main" className="space-y-0.5 px-2 pb-4 pt-2">
        <NavItem href={pageUrl("home",subject,year)} active={view === "home"} onClick={() => goView("home")} icon={<HomeIcon size={19} />}>
          Home
        </NavItem>
        <NavItem href={pageUrl("chat",subject,year)} active={view === "chat"} onClick={() => goView("chat")} icon={<ChatIcon size={19} />}>
          Chat
        </NavItem>
        <div className="px-3 pb-1 pt-5 text-[13px] font-medium text-[color:var(--m-faint)]">Study</div>
        <NavItem href={pageUrl("notes",subject,year)} active={view === "notes" || (view === "topic" && topicFrom === "notes")} onClick={() => goView("notes")} icon={<NotesIcon size={19} />}>
          Notes
        </NavItem>
        <NavItem href={pageUrl("flashcards",subject,year)} active={view === "flashcards"} onClick={() => goView("flashcards")} icon={<CardsIcon size={19} />}>
          Flashcards
        </NavItem>
        <NavItem href={pageUrl("practice",subject,year)} active={view === "practice"} onClick={() => goView("practice")} icon={<PracticeIcon size={19} />}>
          Practice
        </NavItem>
        <NavItem href={pageUrl("exam",subject,year)} active={view === "exam"} onClick={() => goView("exam")} icon={<PaperIcon size={19} />}>
          Papers
        </NavItem>
        <NavItem href={pageUrl("games",subject,year)} active={view === "leaderboard" || view === "games" || view === "blitz" || view === "chess" || isContentGame(view)} onClick={() => goView("games")} icon={<GamesIcon size={19} />}>
          Games
        </NavItem>
        <NavItem href={pageUrl("practicals",subject,year)} active={view === "practicals"} onClick={() => goView("practicals")} icon={<FlaskIcon size={19} />}>
          Required practicals
        </NavItem>
        <NavItem href={pageUrl("progress",subject,year)} active={view === "progress" || (view === "topic" && topicFrom === "progress")} onClick={() => goView("progress")} icon={<ProgressIcon size={19} />}>
          Progress
        </NavItem>
      </nav>

      </div>

      <div className="shrink-0 border-t border-[color:var(--m-divider)] px-3 py-2">
        <NavItem href={pageUrl("home",subject,year,{panel:"settings"})} active={false} onClick={() => { setSettingsOpen(true); setNav(false); }} icon={<SettingsIcon />}>
          Settings
        </NavItem>
      </div>
    </aside>
  );

  return (
    <AppearanceContext.Provider value={appearance}>
    <div
      data-mobic
      data-loading={ready ? undefined : "true"}
      data-theme={resolved}
      data-cb={appearance.colourSafe ? "on" : "off"}
      data-narrow={narrow ? "true" : "false"}
      style={{ ...(buildVars(appearance, resolved) as CSSProperties), ["--zoom" as string]: zoom, zoom, paddingTop: `calc(var(--sat) / ${zoom})`, paddingLeft: `calc(var(--sal) / ${zoom})`, paddingRight: `calc(var(--sar) / ${zoom})`, ...(kbd ? { position: "fixed", left: 0, right: 0, top: `calc(var(--vv-top) / ${zoom})`, height: `calc(var(--vv-h) / ${zoom})` } : { height: `calc(100dvh / ${zoom})` }) }}
      className="flex bg-[color:var(--m-canvas)] text-[color:var(--m-text)]"
    >
      <style dangerouslySetInnerHTML={{ __html: THEME_CSS }} />
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[200] focus:rounded-lg focus:bg-[#1E40AF] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white">
        Skip to main content
      </a>
      {sidebar}
      {nav && <div className="fixed inset-0 z-30 bg-black/60 md:hidden print:hidden" onClick={dismissMenu} />}

      <main id="main" tabIndex={-1} inert={covered || nav} className="flex min-w-0 flex-1 flex-col outline-none" onPaste={onPaste} onDragOver={onDragOver} onDrop={onDrop}>
        <header className="shrink-0 px-4 md:px-6 print:hidden">
          <div className="m-toolbar flex h-14 items-center gap-2 sm:gap-3">
            <button
              type="button"
              aria-controls="main-sidebar"
              aria-expanded={!sidebarHidden}
              aria-label={sidebarHidden ? "Show sidebar" : "Hide sidebar"}
              title={sidebarHidden ? "Show sidebar" : "Hide sidebar"}
              onClick={toggleSidebar}
              className="m-icon-button -ml-2 hidden md:inline-flex"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden>
                <rect x="3" y="4" width="18" height="16" rx="3" />
                <path d="M9 4v16" />
                {sidebarHidden && <path d="m13 9 3 3-3 3" />}
              </svg>
            </button>
            <CourseSwitcher courses={courses} subject={subject} year={year} onPick={pick} onManage={() => setCoursesOpen(true)} />
            <div className="ml-auto flex shrink-0 items-center gap-2">
              {view === "chat" && (
                <button onClick={() => setHistSheet(true)} aria-haspopup="dialog" className="min-h-8 whitespace-nowrap rounded-lg border border-[color:var(--m-border)] px-3 py-1 text-xs text-[color:var(--m-muted)] transition hover:text-[color:var(--m-text)] lg:hidden">
                  History
                </button>
              )}
              {view === "chat" && msgs.length > 0 && (
                <button onClick={newChat} className={`min-h-8 ${historyHidden ? "" : "lg:hidden"} whitespace-nowrap rounded-lg border border-[color:var(--m-border)] px-3 py-1 text-xs text-[color:var(--m-muted)] transition hover:text-[color:var(--m-text)]`}>
                  New chat
                </button>
              )}
              {view === "home" && (
                <button type="button" aria-label="Study Music" aria-haspopup="dialog" aria-controls="study-bank" title="Study Music"
                  onClick={() => document.querySelector<HTMLDialogElement>("#study-bank")?.showModal()}
                  className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-[color:var(--m-muted)] hover:bg-[color:var(--m-track)] hover:text-[color:var(--m-heading)]">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M9 18V6l12-3v12M9 10l12-3" /><ellipse cx="6" cy="18" rx="3" ry="2.5" /><ellipse cx="18" cy="15" rx="3" ry="2.5" />
                  </svg>
                  <span className="hidden sm:inline">Study Music</span>
                </button>
              )}
              {view === "home" ? <HomeHelp /> : !covered && <More />}
            </div>
          </div>
        </header>
        <OfflineNotice />

        <div className="flex min-h-0 flex-1">
        {view === "chat" && (
          <div className={`relative hidden shrink-0 motion-safe:transition-[width] motion-safe:duration-200 lg:block print:hidden ${historyHidden ? "w-0" : "w-[272px]"}`}>
            <button
              type="button"
              aria-label={historyHidden ? "Show chats" : "Hide chats"}
              aria-expanded={!historyHidden}
              aria-controls="chat-history-panel"
              onClick={() => setHistoryHidden(hidden => !hidden)}
              className="absolute left-full top-1/2 z-10 flex w-7 -translate-y-1/2 flex-col items-center gap-1.5 rounded-r-xl border border-l-0 border-[color:var(--m-border)] bg-[color:var(--m-sidebar)] py-3 text-xs font-medium text-[color:var(--m-muted)] hover:bg-[color:var(--m-track)]"
            >
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d={historyHidden ? "m9 6 6 6-6 6" : "m15 6-6 6 6 6"} />
              </svg>
              <span className="[writing-mode:vertical-rl]">History</span>
            </button>
            <div className="flex h-full justify-end overflow-hidden">
              <aside id="chat-history-panel" aria-label="Chat history" inert={historyHidden} className="flex w-[272px] shrink-0 flex-col border-r border-[color:var(--m-divider)] bg-[color:var(--m-sidebar)]">
                <ChatHistory chats={chats} activeId={activeId} headingId="hist-col" onOpen={openById} onDelete={deleteChat} onNew={newChat} />
              </aside>
            </div>
          </div>
        )}
        <div className="m-workspace flex min-h-0 min-w-0 flex-1 flex-col">
        <div ref={scrollRef} className={`m-scroll min-h-0 flex-1 px-4 md:px-8 xl:px-10 ${view === "chat" && !msgs.length ? "m-empty-chat" : ""} ${covered || nav ? "overflow-hidden" : "overflow-y-auto"}`}>
          {view === "exam" && <div className="m-fade">
            <ExamView
              key={screenKey + year}
              subject={subject}
              year={year}
              onSwitchToBiology={() => pick("aqa-biology")}
              onSavePaper={(r) => setPapers((p) => [r, ...p])}
              start={examStart}
              onStarted={() => setExamStart(null)}
              onOpenTopic={(name) => {
                const t = allTopicsOf(subject).find((x) => x.name === name);
                if (t) openTopic(t.id, "progress");
              }}
              onRevise={(t) => {
                goView("chat");
                send(`I lost marks on "${t}" in a practice paper. Teach me the key ideas I need, then ask me one exam-style question on it.`);
              }}
            />
          </div>}
          {view === "flashcards" && (
            <div className="m-fade m-page space-y-3">
              <header>
                <h1 className="m-title">Flashcards</h1>
                <p className="mt-1 text-[15px] text-[color:var(--m-muted)]">Study a deck or create your own cards with text, photos and AI.</p>
              </header>
              <FlashcardsGame key={screenKey} embedded course={FLASHCARD_SUBJECT[subject]} onClose={() => goView("home")} />
            </div>
          )}
          {view === "practicals" && (
            <div className="m-fade m-page">
              <RequiredPracticals key={screenKey} embedded course={FLASHCARD_SUBJECT[subject]} onClose={() => goView("home")} />
            </div>
          )}
          {view === "leaderboard" && <Leaderboard subject={subject} year={year} />}
          {view === "games" && (
            <div className="m-fade">
              <GamesHub subject={subject} onPlay={(id) => goView(id as View)} />
            </div>
          )}
          {view === "practice" && (
            <div className="m-fade h-full">
              <PracticeView key={screenKey + year}
                subject={subject}
                year={year}
                launch={practiceLaunch}
                onLaunched={() => setPracticeLaunch(null)}
                onAsk={(p) => {
                  goView("chat");
                  send(p);
                }}
                onOpenTopic={(id) => openTopic(id, "progress")}
              />
            </div>
          )}
          {view === "progress" && (
            <div className="m-fade m-container">
              <ProgressView streak={streak} subject={subject} year={year} actions={progressActions} />
            </div>
          )}
          {view === "notes" && (
            <div className="m-fade">
              <NotesView subject={subject} year={year} onOpenTopic={(id) => openTopic(id, "notes")} actions={progressActions} />
            </div>
          )}
          {view === "topic" && topicId && (
            <div className="m-fade m-container">
              <TopicPage key={`${subject}-${topicId}`} subject={subject} year={year} topicId={topicId} from={topicFrom} onBack={() => goView(topicFrom)} actions={progressActions} />
            </div>
          )}
          {view === "home" && (
            <div className="m-fade m-page m-container">
              <div className="home-first">
                <Dashboard
                  subject={subject}
                  name={studentName}
                  greeting={greeting}
                  stats={courseStats}
                  courses={courses}
                  onManageCourses={() => setCoursesOpen(true)}
                  lastChat={chats[0] ?? null}
                  onPractise={(sj) => goView("practice", {}, sj)}
                  onOpenChat={openChat}
                  focus={focus}
                  onOpenTopic={(id, sj) => {
                    // a course row that is not the active one: switch to it first, or its topic id points at the wrong subject
                    openTopic(id, "progress", sj);
                  }}
                />
              </div>
              <div className="home-directory print:hidden"><Footer /></div>
            </div>
          )}

          {view === "chat" && !msgs.length && (
            <ChatWelcome name={studentName} prompts={starters}>{chatSuggestions}</ChatWelcome>
          )}
          {view === "chat" && msgs.length > 0 && (
            <div className="m-conversation m-fade mx-auto flex w-full max-w-3xl flex-col gap-7">
              <h1 className="sr-only">Conversation</h1>
              {msgs.map((m) => (
                <div key={m.id} id={`msg-${m.id}`} className="scroll-mt-4">
                  {m.role === "user" ? (
                    <div className="flex justify-end">
                      <div className="min-w-0 max-w-[85%] space-y-2 rounded-[1.25rem] bg-[color:var(--m-box)] px-4 py-2.5 text-[color:var(--m-heading)]">
                        {m.hadImage && !m.images?.length && <p className="text-xs text-[color:var(--m-muted)]">Photo removed after sending</p>}
                        {!!m.images?.length && (
                          <div className="flex flex-wrap gap-2">
                            {m.images.map((u, i) => (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img key={i} src={u} alt="Attachment" className="h-24 rounded-lg border border-[color:var(--m-border)] object-cover" />
                            ))}
                          </div>
                        )}
                        <div className="whitespace-pre-wrap break-words text-base leading-relaxed">{m.content}</div>
                      </div>
                    </div>
                  ) : m.data ? (
                    <Reply m={m} busy={loading} onStep={send} onRegenerate={m === msgs[msgs.length - 1] ? regenerate : undefined} />
                  ) : null}
                </div>
              ))}

              {showLoading && (
                <div role="status" className="flex items-center gap-3 text-[15px] text-[color:var(--m-muted)]">
                  <span className="size-2 animate-pulse rounded-full bg-[color:var(--m-muted)]" aria-hidden />
                  <Waiting />
                </div>
              )}
              {sendFailed && (
                <div role="alert" className="ml-auto flex max-w-[85%] flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-[color:var(--m-error-border)] bg-[color:var(--m-error-bg)] px-3 py-2 text-sm text-[color:var(--m-error-text)]">
                  <span className="min-w-0 flex-1">{error}</span>
                  {canRetry && (
                    <button onClick={retry} className="min-h-9 shrink-0 font-semibold underline underline-offset-4 hover:no-underline">
                      {msgs[msgs.length - 1].images?.length ? "Re-attach image and try again" : "Try again"}
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {view === "chat" && (
          <div className="m-compose-area shrink-0 px-4 pb-2 pt-2 md:px-8 md:pb-4 xl:px-10 print:hidden">
            <div className="m-page"><div className="mx-auto max-w-3xl space-y-2.5">
              {/* Problems with the draft (an unreadable photo) stay by the composer; a failed reply shows under its question. */}
              {error === supportMessage && (
                <section role="alert" className="max-h-[38dvh] overflow-y-auto rounded-xl border border-[color:var(--m-border)] bg-[color:var(--m-surface)] p-4">
                  <h2 className="font-semibold">You deserve support</h2>
                  <p className="mt-1 text-sm leading-relaxed">{supportMessage}</p>
                </section>
              )}
              {error && error !== supportMessage && !sendFailed && (
                <div role="alert" className="rounded-lg border border-[color:var(--m-error-border)] bg-[color:var(--m-error-bg)] px-3 py-2 text-sm text-[color:var(--m-error-text)]">
                  {error}
                </div>
              )}

              {(imgs.length > 0 || pending > 0) ? (
                <p className="text-xs text-[color:var(--m-muted)]">Cover names and candidate numbers before sending. Artificial intelligence receives your photos, text and recent messages. Mobic removes the photos from the chat after replying.</p>
              ) : !msgs.length && (
                <p className="text-xs text-[color:var(--m-muted)]">Artificial intelligence receives your text and recent messages to generate a reply. Your chat history is saved in this browser until you delete it.</p>
              )}
              {(imgs.length > 0 || pending > 0) && (
                <div className="m-attachments flex items-center gap-2 overflow-x-auto p-1.5">
                  {imgs.map((u, i) => (
                    <div key={i} className="relative shrink-0">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={u} alt="Attachment preview" className="h-16 max-w-24 rounded-lg border border-[color:var(--m-border)] object-cover" />
                      <button
                        onClick={() => setImgs((p) => p.filter((_, j) => j !== i))}
                        className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full border border-[color:var(--m-border)] bg-[color:var(--m-surface)] text-xs text-[color:var(--m-muted)] hover:text-[color:var(--m-text)]"
                        aria-label="Remove image"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                  {pending > 0 && (
                    <span role="status" className="text-xs text-[color:var(--m-muted)]">
                      Preparing photo...
                    </span>
                  )}
                </div>
              )}

              <div className="m-composer rounded-[1.4rem] p-2 sm:p-2.5">
                <textarea
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    // ignore Enter while an IME (e.g. Japanese/Chinese keyboard) is composing text
                    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      send();
                    }
                  }}
                  id="composer"
                  rows={1}
                  aria-label="Your question or answer"
                  placeholder={msgs.length ? "Ask a follow-up…" : narrow ? "Ask a question…" : "Ask a question or paste your answer…"}
                  className="block max-h-[min(10rem,25dvh)] min-h-11 w-full resize-none bg-transparent px-2.5 py-2 text-base leading-relaxed text-[color:var(--m-text)] placeholder:text-[color:var(--m-faint)]"
                />
                <div className="m-compose-tools flex items-center gap-1">
                  <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => { addFiles(Array.from(e.target.files ?? [])); e.target.value = ""; }} />
                  <button onClick={() => fileRef.current?.click()} className="m-icon-button rounded-full" aria-label="Attach image" title="Attach image (or paste a screenshot)">
                    <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden><path d="M4 12h16M12 4v16"/></svg>
                  </button>
                  <label className="flex min-w-0 items-center gap-1 text-sm text-[color:var(--m-muted)]">
                    <span className="hide-narrow">Marks</span>
                    <select aria-label="Marks" value={marks} onChange={(e) => setMarks(Number(e.target.value))}
                      className="min-h-10 min-w-0 rounded-lg bg-transparent px-1 text-sm font-medium hover:bg-[color:var(--m-track)]">
                      {markOptions.map((n) => <option key={n} value={n}>{n === 0 ? "Auto" : `${n} ${n === 1 ? "mark" : "marks"}`}</option>)}
                    </select>
                  </label>
                  <button onClick={() => send()} aria-label="Send" title="Send" disabled={loading || pending > 0 || !hasContent}
                    className="ml-auto grid size-11 shrink-0 place-items-center rounded-full bg-primary text-white transition enabled:hover:brightness-110 disabled:cursor-not-allowed disabled:bg-[color:var(--m-track)] disabled:text-[color:var(--m-faint)]">
                    <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 20V4m-7 7 7-7 7 7"/></svg>
                  </button>
                </div>
              </div>
            </div></div>
          </div>
        )}
        </div>
        </div>
      <nav aria-label="Quick navigation" inert={covered} className={`${kbd ? "!hidden" : ""} m-quick-nav grid shrink-0 grid-cols-5 border-t border-[color:var(--m-divider)] bg-[color:var(--m-sidebar)] pb-[var(--sab)] md:hidden print:hidden`}>
        {([
          ["home", "Home", <HomeIcon key="h" size={20} />],
          ["chat", "Chat", <ChatIcon key="c" size={20} />],
          ["practice", "Practice", <PracticeIcon key="p" size={20} />],
          ["progress", "Progress", <ProgressIcon key="pr" size={20} />],
        ] as [View, string, ReactNode][]).map(([v, label, icon]) => {
          const on = view === v || (v === "progress" && view === "topic" && topicFrom === "progress");
          return (
            <button key={v} onClick={() => goView(v)} aria-current={on ? "page" : undefined} className={`flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold transition ${on ? "text-[color:var(--m-accent-text)]" : "text-[color:var(--m-faint)]"}`}>
              {icon}
              {label}
            </button>
          );
        })}
        <button ref={moreButton} onClick={() => setNav(true)} aria-controls="main-sidebar" aria-expanded={nav} className={`flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold ${["notes", "games", "flashcards", "practicals"].includes(view) || (view === "topic" && topicFrom === "notes") ? "text-[color:var(--m-accent-text)]" : "text-[color:var(--m-faint)]"}`}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M4 6h16M4 12h16M4 18h16" /></svg>
          Menu
        </button>
      </nav>
      </main>
      {view === "blitz" && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-[color:var(--m-canvas)] pt-[var(--sat)] text-[color:var(--m-text)]">
          <BlitzGame key={screenKey}
            initialSubject={subject}
            onAskAI={(p) => { goView("chat"); send(p); }}
            onClose={() => goView("games")}
          />
        </div>
      )}
      {view === "chess" && (
        <div className="fixed inset-0 z-50 overflow-hidden bg-[color:var(--m-canvas)] pt-[var(--sat)] text-[color:var(--m-text)]">
          <ChessRevisionGame key={revision}
            initialSubject={subject}
            onAskAI={(p) => { goView("chat"); send(p); }}
            onClose={() => goView("games")}
          />
        </div>
      )}
      {isContentGame(view) && (
        <GameHost key={screenKey + view + year}
          id={view}
          subject={subject}
          year={year}
          topicId={gameTopic ?? undefined}
          onClose={() => {
            if (gameTopic) openTopic(gameTopic, topicFrom);
            else goView("games");
          }}
          onAskAI={(p) => {
            goView("chat");
            send(p);
          }}
        />
      )}
      {settingsOpen && (
        <SettingsModal
          name={studentName}
          onName={(n) => {
            setStudentName(n);
            try {
              localStorage.setItem(NAME_KEY, n);
            } catch {}
          }}
          appearance={appearance}
          resolved={resolved}
          onChange={changeAppearance}
          courses={courses}
          onManageCourses={() => {
            setCoursesOpen(true);
          }}
          onTour={() => {
            setTourOpen(true);
          }}
          onClose={() => setSettingsOpen(false)}
        />
      )}
      {coursesOpen && (
        <CoursesModal
          options={SUBJECT_CARDS.map((c) => ({ id: c.id, name: c.name, code: c.code, colour: SUBJECT_THEME[c.id].ring }) as CourseOption)}
          courses={courses}
          required={courses.length === 0}
          onChange={changeCourses}
          onClose={() => setCoursesOpen(false)}
        />
      )}
      {historyOpen && (
        <HistoryModal
          key={historyOpen}
          records={papers}
          initial={historyOpen}
          onDelete={(id) => setPapers((p) => p.filter((r) => r.id !== id))}
          onClose={() => setHistoryOpen(null)}
        />
      )}
      {histSheet && (
        <div className="fixed inset-0 z-50 lg:hidden print:hidden">
          <div className="absolute inset-0 bg-black/55" onClick={() => setHistSheet(false)} />
          <div role="dialog" aria-modal="true" aria-labelledby="hist-sheet" className="absolute inset-x-0 bottom-0 top-[max(4rem,calc(var(--sat)+1rem))] flex flex-col rounded-t-2xl border-t border-[color:var(--m-border)] bg-[color:var(--m-sidebar)] pb-[var(--sab)] m-dialog-shadow">
            <div aria-hidden className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-[color:var(--m-border)]" />
            <ChatHistory chats={chats} activeId={activeId} headingId="hist-sheet" sheet onClose={() => setHistSheet(false)} onOpen={openById} onDelete={deleteChat} onNew={() => { newChat(); setHistSheet(false); }} />
          </div>
        </div>
      )}
      {tourOpen && <NameWelcomeModal mode="tour" onSave={() => setTourOpen(false)} />}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-16 z-[60] flex justify-center px-4 print:hidden">
        {deleted && (
          <div className="pointer-events-auto flex items-center gap-4 rounded-xl bg-neutral-900 px-4 py-2.5 text-sm text-white shadow-xl">
            <span>Chat deleted</span>
            <button onClick={undoDelete} className="min-h-9 font-semibold text-sky-300 underline underline-offset-4 hover:no-underline">
              Undo
            </button>
          </div>
        )}
      </div>
    </div>
    </AppearanceContext.Provider>
  );
}
