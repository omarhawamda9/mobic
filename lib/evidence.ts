/**
 * The evidence log: one small record each time a student's work is scored (a paper question, a game answer, a tutor mark).
 * Everything on the Progress page is calculated from this. It stays on this device.
 */
import type { Subject } from "@/types/mobic";
import { resolveTopic } from "@/lib/topics";

export type Source = "paper" | "practice" | "selfmark" | "markscheme" | "tutor" | "daily" | "blitz" | "chess" | "match" | "gravity" | "hangman" | "order";

export interface Evidence {
  /** time, ms */
  t: number;
  s: Subject;
  /** topic id, or null when it could not be placed */
  k: string | null;
  src: Source;
  got: number;
  max: number;
  /** a stable key: saving the same thing again replaces it instead of counting twice */
  ref?: string;
}

const KEY = "mobic.evidence.v1";
const CAP = 6000;

const read = (): Evidence[] => {
  if (typeof window === "undefined") return [];
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((e) => e && typeof e.t === "number" && typeof e.got === "number" && typeof e.max === "number") : [];
  } catch {
    return [];
  }
};
const write = (list: Evidence[]) => {
  for (const n of [CAP, 3000, 1000]) {
    try {
      localStorage.setItem(KEY, JSON.stringify(list.slice(-n)));
      return;
    } catch {
      /* try a smaller list */
    }
  }
};

export interface Input {
  subject: Subject;
  /** a topic id, or loose text to resolve */
  topic?: string | null;
  /** the question text, to help place it when `topic` is only a coarse hint */
  text?: string;
  src: Source;
  got: number;
  max: number;
  ref?: string;
}

/** Records one or more results in a single write. Fails quietly: progress tracking must never break a game. */
export function recordEvidence(items: Input | Input[]) {
  try {
    const list = Array.isArray(items) ? items : [items];
    if (!list.length) return;
    let cur = read();
    const refs = new Set(list.map((i) => i.ref).filter(Boolean));
    if (refs.size) cur = cur.filter((e) => !e.ref || !refs.has(e.ref));
    const now = Date.now();
    for (const i of list) {
      if (!(i.max > 0)) continue;
      cur.push({ t: now, s: i.subject, k: resolveTopic(i.subject, i.topic ?? null, i.text ?? ""), src: i.src, got: Math.max(0, Math.min(i.got, i.max)), max: i.max, ref: i.ref });
    }
    write(cur);
  } catch {
    /* ignore */
  }
}

export const readEvidence = (subject?: Subject): Evidence[] => (subject ? read().filter((e) => e.s === subject) : read());
export const clearEvidence = () => {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
};

/* ---- the student's own "how confident am I" ratings ---- */
export type Rating = "shaky" | "ok" | "confident";
const RKEY = "mobic.ratings.v1";
export const readRatings = (): Record<string, Rating> => {
  try {
    return JSON.parse(localStorage.getItem(RKEY) ?? "{}") ?? {};
  } catch {
    return {};
  }
};
export const writeRating = (subject: Subject, topicId: string, r: Rating | null) => {
  try {
    const all = readRatings();
    const k = `${subject}:${topicId}`;
    if (r) all[k] = r;
    else delete all[k];
    localStorage.setItem(RKEY, JSON.stringify(all));
  } catch {
    /* ignore */
  }
};
