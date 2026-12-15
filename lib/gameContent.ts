/** Loads the per-subject game content (glossary, step sequences) on demand, and small helpers the games share. */
import type { Subject } from "@/types/mobic";
import { getTopic, siblingIds } from "@/lib/topics";

export interface Term {
  term: string;
  definition: string;
  /** topic id from content/topics */
  topic?: string;
}
export interface Sequence {
  id: string;
  title: string;
  steps: string[];
  topic?: string;
}

const glossaries = new Map<Subject, Term[]>();
const sequences = new Map<Subject, Sequence[]>();

export async function loadGlossary(subject: Subject): Promise<Term[]> {
  const hit = glossaries.get(subject);
  if (hit) return hit;
  const mod = await import(`@/content/glossary/${subject}.json`);
  const list = (mod.default ?? mod) as Term[];
  glossaries.set(subject, list);
  return list;
}

export async function loadSequences(subject: Subject): Promise<Sequence[]> {
  const hit = sequences.get(subject);
  if (hit) return hit;
  const mod = await import(`@/content/sequences/${subject}.json`);
  const list = (mod.default ?? mod) as Sequence[];
  sequences.set(subject, list);
  return list;
}

/* ---------- random helpers ---------- */

export type Rng = () => number;

/** Same string in, same sequence out: lets everyone on a course get the same Daily Challenge. */
export function seededRng(seed: string): Rng {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = (h = Math.imul(h ^ (h >>> 16), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffled<T>(list: readonly T[], rng: Rng = Math.random): T[] {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/* ---------- typed answers ---------- */

/** Lower-case, no accents or punctuation, single spaces. */
export const normalise = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const distance = (a: string, b: string) => {
  const dp = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[b.length];
};

/** Right answer, ignoring case and punctuation, allowing one slip in a long word (so "osmosys" counts). */
export const isCloseEnough = (typed: string, term: string) => {
  const a = normalise(typed);
  const b = normalise(term);
  if (!a) return false;
  if (a === b) return true;
  return b.length >= 7 && distance(a, b) <= 1;
};

export type Scope = "all" | "topic" | "unit" | "course";

/**
 * Content for one topic if there is at least `min` of it; otherwise the whole unit it belongs to; otherwise the whole course.
 * `scope` says which happened so the game can tell the student.
 */
export function forTopic<T extends { topic?: string }>(items: T[], topicId: string | undefined, min: number, subject?: Subject): { items: T[]; scope: Scope } {
  if (!topicId) return { items, scope: "all" };
  const mine = items.filter((i) => i.topic === topicId);
  if (mine.length >= min) return { items: mine, scope: "topic" };
  if (subject) {
    const sib = new Set(siblingIds(subject, topicId));
    const unit = items.filter((i) => i.topic && sib.has(i.topic));
    if (unit.length >= min) return { items: unit, scope: "unit" };
  }
  return { items, scope: "course" };
}

export function scopeText(subject: Subject, topicId: string | undefined, scope: Scope, noun: string): string {
  const t = topicId ? getTopic(subject, topicId) : undefined;
  if (!t || scope === "all") return "";
  if (scope === "topic") return `${noun} from ${t.name}.`;
  if (scope === "unit") return `Not many ${noun.toLowerCase()} on ${t.name} yet, so these are from the whole unit: ${t.unit}.`;
  return `Not many ${noun.toLowerCase()} on ${t.name} yet, so these are from the whole course.`;
}
