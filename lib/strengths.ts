/**
 * Turns the evidence log into topic strengths, a predicted-grade range and ordered next steps.
 * Plain rules, so every message can say why.
 */
import type { Subject } from "@/types/mobic";
import type { Evidence, Rating, Source } from "@/lib/evidence";
import { topicsFor, type Topic } from "@/lib/topics";
import { getSubject } from "@/lib/subjects";

export type State = "none" | "thin" | "needs" | "getting" | "strong";

/** Exam-style work counts for more than quick games. */
const WEIGHT: Record<Source, number> = { paper: 1, practice: 1, selfmark: 1, markscheme: 1, tutor: 1, order: 0.7, daily: 0.6, blitz: 0.6, chess: 0.6, match: 0.4, gravity: 0.4, hangman: 0.4 };
const EXAM_STYLE: Source[] = ["paper", "practice", "selfmark", "markscheme", "tutor"];
const HALF_LIFE_DAYS = 21;
const MIN_EVIDENCE = 3; // results before a topic gets a label
const DAY = 86_400_000;

export interface TopicStrength {
  topic: Topic;
  unit: string;
  /** results recorded (a paper question or a game answer is one each) */
  n: number;
  /** recency-weighted percentage, or null with too little evidence */
  pct: number | null;
  state: State;
  lastSeen: number | null;
  /** days since the last result */
  idleDays: number | null;
  /** distinct days with results */
  sessions: number;
  /** change over the last two weeks versus before, in percentage points, when there is enough to compare */
  trend: number | null;
  rating: Rating | null;
  /** the student said confident but the results say needs work, or the reverse */
  mismatch: "over" | "under" | null;
  /** strong or getting there, but not practised for a while */
  due: boolean;
}

const pctOf = (list: Evidence[], now: number, decay: boolean) => {
  let g = 0;
  let m = 0;
  for (const e of list) {
    const age = (now - e.t) / DAY;
    const w = WEIGHT[e.src] * (decay ? 0.5 ** (age / HALF_LIFE_DAYS) : 1);
    g += w * (e.got / e.max);
    m += w;
  }
  return m ? (g / m) * 100 : null;
};

export function computeStrengths(subject: Subject, year: 12 | 13, evidence: Evidence[], ratings: Record<string, Rating>, now = Date.now(), includeOptions = false): TopicStrength[] {
  // Unchosen options must not lower coverage or drive recommendations.
  return topicsFor(subject, year).filter(t => includeOptions || !t.optIn || evidence.some(e => e.s === subject && e.k === t.id)).map((topic) => {
    const mine = evidence.filter((e) => e.s === subject && e.k === topic.id);
    const n = mine.length;
    const pct = n >= MIN_EVIDENCE ? pctOf(mine, now, true) : null;
    const last = mine.length ? Math.max(...mine.map((e) => e.t)) : null;
    const idleDays = last ? Math.floor((now - last) / DAY) : null;
    const sessions = new Set(mine.map((e) => new Date(e.t).toDateString())).size;
    const recent = mine.filter((e) => now - e.t <= 14 * DAY);
    const older = mine.filter((e) => now - e.t > 14 * DAY);
    const trend = recent.length >= 3 && older.length >= 3 ? Math.round(pctOf(recent, now, false)! - pctOf(older, now, false)!) : null;
    const state: State = n === 0 ? "none" : pct === null ? "thin" : pct < 50 ? "needs" : pct < 75 ? "getting" : "strong";
    const rating = ratings[`${subject}:${topic.id}`] ?? null;
    const mismatch = rating === "confident" && state === "needs" ? "over" : rating === "shaky" && state === "strong" ? "under" : null;
    const due = (state === "strong" || state === "getting") && idleDays !== null && idleDays >= 14;
    return { topic, unit: topic.unit, n, pct: pct === null ? null : Math.round(pct), state, lastSeen: last, idleDays, sessions, trend, rating, mismatch, due };
  });
}

export const STATE_LABEL: Record<State, string> = { none: "Not started", thin: "Early days", needs: "Needs work", getting: "Getting there", strong: "Strong" };

/** Weakest first: needs work, then due, then not started, early days, getting there, strong. */
export function priority(s: TopicStrength): number {
  const base = { needs: 100 - (s.pct ?? 0), none: 45, thin: 40, getting: 30 - (s.pct ?? 0) / 10, strong: 0 }[s.state];
  const stale = s.due ? 25 : 0;
  const rate = s.rating === "shaky" ? 12 : s.rating === "confident" && s.state !== "needs" ? -5 : 0;
  return base + stale + rate;
}

export const rank = (list: TopicStrength[]) => [...list].sort((a, b) => priority(b) - priority(a));

export interface Reason {
  text: string;
}
/** One sentence on why this topic is being suggested. */
export function why(s: TopicStrength): string {
  const unit = (n: number) => `${n} ${n === 1 ? "result" : "results"}`;
  if (s.state === "none") return "You haven't practised this yet.";
  if (s.state === "thin") return `Only ${unit(s.n)} so far, not enough to judge yet.`;
  const base = `About ${s.pct}% from ${unit(s.n)} over ${s.sessions} ${s.sessions === 1 ? "day" : "days"}`;
  if (s.state === "needs") return s.mismatch === "over" ? `${base}. You said you feel confident, so this is worth a second look.` : `${base}.`;
  if (s.due) return `${base}, but you haven't practised it for ${s.idleDays} days.`;
  return `${base}.`;
}

/** An early grade range from exam-style work only. Null until there is enough to say anything honest. */
export function predictGrade(subject: Subject, strengths: TopicStrength[], evidence: Evidence[], now = Date.now()) {
  const exam = evidence.filter((e) => e.s === subject && EXAM_STYLE.includes(e.src));
  const topicsHit = new Set(exam.filter((e) => e.k).map((e) => e.k)).size;
  const enough = exam.length >= 12 && topicsHit >= Math.min(3, strengths.length);
  if (!enough) return { ready: false as const, have: exam.length, need: 12 };
  const pct = pctOf(exam, now, true)!;
  const grades = getSubject(subject).boundaries;
  const at = (p: number) => grades.find(([, min]) => p >= min)?.[0] ?? "U";
  const lo = at(pct - 7);
  const hi = at(pct + 7);
  return { ready: true as const, pct: Math.round(pct), lo, hi, order: [...grades.map(([g]) => g), "U"], range: lo === hi ? lo : `${lo} to ${hi}`, provisional: getSubject(subject).boundariesProvisional, n: exam.length };
}

export interface UnitStrength {
  unit: string;
  topics: TopicStrength[];
  /** results across all its topics */
  n: number;
  pct: number | null;
  state: State;
  /** how many of its topics have any results */
  started: number;
}

/** Topics grouped by unit (in specification order), with a pooled strength for each unit. */
export function computeUnits(strengths: TopicStrength[], evidence: Evidence[], now = Date.now()): UnitStrength[] {
  const out: UnitStrength[] = [];
  for (const s of strengths) {
    let u = out.find((x) => x.unit === s.unit);
    if (!u) out.push((u = { unit: s.unit, topics: [], n: 0, pct: null, state: "none", started: 0 }));
    u.topics.push(s);
  }
  for (const u of out) {
    const ids = new Set(u.topics.map((t) => t.topic.id));
    const mine = evidence.filter((e) => e.k && ids.has(e.k));
    u.n = mine.length;
    u.started = u.topics.filter((t) => t.n > 0).length;
    u.pct = mine.length >= MIN_EVIDENCE + 2 ? Math.round(pctOf(mine, now, true)!) : null;
    u.state = u.n === 0 ? "none" : u.pct === null ? "thin" : u.pct < 50 ? "needs" : u.pct < 75 ? "getting" : "strong";
  }
  return out;
}

/** One short, kind sentence about the distance from the estimate to the student's target grade. */
export function targetGap(order: string[], hi: string, target: string): string {
  const a = order.indexOf(hi);
  const b = order.indexOf(target);
  if (a < 0 || b < 0) return "";
  if (a <= b) return `Your estimate already reaches your target of ${target}. Keep it there.`;
  const n = a - b;
  return `About ${n} ${n === 1 ? "grade" : "grades"} to go to reach ${target}. The topics below are the quickest way there.`;
}

/** One line of advice for a topic, in the order a student should try things. */
export function advice(s: TopicStrength): string {
  if (s.mismatch === "over") return "You said you feel confident, but your results say otherwise. Read the notes, then try some short questions.";
  if (s.state === "none") return "Not started. Read the notes, or try a few short questions.";
  if (s.state === "thin") return "A few more answers will give you a score for this topic.";
  if (s.state === "needs") return "Read the notes, then try some short questions to build up your score.";
  if (s.due) return "Worth a refresh: it's been a while since you practised this.";
  if (s.state === "getting") return "Mix in medium and extended questions to push this up.";
  return "Looking strong. Keep it fresh with the occasional question.";
}
