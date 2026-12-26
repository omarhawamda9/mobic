/** Question practice: tests (a set of questions with the student's answers and marks), saved questions, and target grades. All on this device. */
import type { Subject } from "@/types/mobic";
import type { PaperQuestion } from "@/lib/content";
import { shuffled } from "@/lib/gameContent";

export type Length = "short" | "medium" | "extended";
export const LENGTH_LABEL: Record<Length, string> = { short: "Short (1 to 3 marks)", medium: "Medium (4 to 6 marks)", extended: "Extended (7+ marks)" };
export const lengthOf = (marks: number): Length => (marks <= 3 ? "short" : marks <= 6 ? "medium" : "extended");

export interface Attempt {
  answer: string;
  got?: number;
  /** Who marked it: "self" is the student with the tick boxes, "tutor" is the AI. */
  by?: "tutor" | "self";
  /** Which mark-scheme points the student ticked (indexes), so the boxes come back as they left them. */
  ticks?: number[];
  /** The student's own mark when the AI was asked for a second opinion afterwards. */
  selfGot?: number;
  feedback?: string;
  improve?: string;
  points?: { awarded: boolean; comment: string }[];
  viewed?: boolean;
}
export interface Test {
  id: string;
  subject: Subject;
  name: string;
  qids: string[];
  attempts: Record<string, Attempt>;
  createdAt: number;
  updatedAt: number;
}

const TESTS = "mobic.tests.v1";
const SAVED = "mobic.saved.v1";
const TARGET = "mobic.targets.v1";
const parse = <T,>(k: string, d: T): T => {
  try {
    return (JSON.parse(localStorage.getItem(k) ?? "") as T) ?? d;
  } catch {
    return d;
  }
};
const put = (k: string, v: unknown) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    /* storage full: practice still works, it just will not be remembered */
  }
};

export const readTests = (subject?: Subject): Test[] => {
  const all = parse<Test[]>(TESTS, []);
  return (Array.isArray(all) ? all : []).filter((t) => !subject || t.subject === subject).sort((a, b) => b.updatedAt - a.updatedAt);
};
export function writeTest(t: Test) {
  const all = parse<Test[]>(TESTS, []).filter((x) => x.id !== t.id);
  all.push({ ...t, updatedAt: Date.now() });
  put(TESTS, all.sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 40));
}
export function deleteTest(id: string) {
  put(TESTS, parse<Test[]>(TESTS, []).filter((x) => x.id !== id));
}

export const readSaved = (subject: Subject): string[] => parse<Record<string, string[]>>(SAVED, {})[subject] ?? [];
export function toggleSaved(subject: Subject, qid: string): boolean {
  const all = parse<Record<string, string[]>>(SAVED, {});
  const cur = new Set(all[subject] ?? []);
  const on = !cur.has(qid);
  if (on) cur.add(qid);
  else cur.delete(qid);
  all[subject] = [...cur];
  put(SAVED, all);
  return on;
}

export const readTarget = (subject: Subject): string | null => parse<Record<string, string>>(TARGET, {})[subject] ?? null;
export function writeTarget(subject: Subject, grade: string | null) {
  const all = parse<Record<string, string>>(TARGET, {});
  if (grade) all[subject] = grade;
  else delete all[subject];
  put(TARGET, all);
}

export interface BuildOptions {
  topicNames: string[];
  lengths: Length[];
  count: number;
  year: 12 | 13;
  savedOnly?: boolean;
  saved?: string[];
}

/** Picks questions, putting ones the student has not attempted before first. */
export function buildQuestionSet(bank: PaperQuestion[], o: BuildOptions, attempted: Set<string>): PaperQuestion[] {
  let pool = bank.filter((q) => q.year <= o.year);
  if (o.topicNames.length) pool = pool.filter((q) => o.topicNames.includes(q.topic));
  else if (!o.savedOnly) pool = pool.filter(q => !q.optIn);
  if (o.lengths.length) pool = pool.filter((q) => o.lengths.includes(lengthOf(q.marks)));
  if (o.savedOnly) pool = pool.filter((q) => o.saved?.includes(q.id));
  const fresh = shuffled(pool.filter((q) => !attempted.has(q.id)));
  const seen = shuffled(pool.filter((q) => attempted.has(q.id)));
  return [...fresh, ...seen].slice(0, o.count);
}

export const attemptedIds = (subject: Subject): Set<string> => {
  const s = new Set<string>();
  for (const t of readTests(subject)) for (const [id, a] of Object.entries(t.attempts)) if (a.got !== undefined) s.add(id);
  return s;
};
