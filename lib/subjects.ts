/**
 * Subject data lives in /content (subjects.json, prompts.json, questions/<id>.json), not in code.
 * This file is the only place that reads the metadata; everything else asks it.
 * Adding a subject: add its record + prompts + question file, add the id to the Subject type, run `npm run validate`.
 */
import subjectsJson from "@/content/subjects.json";
import promptsJson from "@/content/prompts.json";
import type { Subject } from "@/types/mobic";

export type Year = 12 | 13;

export interface SubjectInfo {
  id: Subject;
  /** Short name used on buttons and in lists, e.g. "Biology". */
  name: string;
  /** Full name with board and code, e.g. "AQA A-Level Biology (7402)". */
  fullName: string;
  /** e.g. "AQA 7402". */
  code: string;
  specLabel: string;
  /** Identity colour: a small dot and the selected-row marker only. */
  colour: string;
  /** Printed at the top of an exam sheet, by year. */
  examTitle: Record<"12" | "13", string>;
  /** Minimum % for each grade, highest first. */
  boundaries: [string, number][];
  /** True while the boundaries are estimates, not the published ones. */
  boundariesProvisional: boolean;
  /** How the games name and draw this subject. */
  game: { word: string; scene: string };
}

export const SUBJECT_LIST = subjectsJson as unknown as SubjectInfo[];
export const SUBJECT_IDS = SUBJECT_LIST.map((s) => s.id);

const BY_ID = new Map(SUBJECT_LIST.map((s) => [s.id, s]));
export const getSubject = (id: Subject): SubjectInfo => {
  const s = BY_ID.get(id);
  if (!s) throw new Error(`Unknown subject: ${id}`);
  return s;
};
export const isSubject = (id: unknown): id is Subject => typeof id === "string" && BY_ID.has(id as Subject);

export const examTitle = (id: Subject, year: Year) => getSubject(id).examTitle[String(year) as "12" | "13"];
export const gradeFor = (id: Subject, pct: number) => getSubject(id).boundaries.find(([, min]) => pct >= min)?.[0] ?? "U";
export const starterPrompts = (id: Subject): string[] => (promptsJson as Record<string, string[]>)[id] ?? [];

/** The games name subjects by a word ("Mathematics") or a scene key ("mathematics"); these find the course. */
export const subjectFromGameWord = (word: string): Subject | null => SUBJECT_LIST.find((s) => s.game.word === word)?.id ?? null;
export const subjectFromScene = (scene: string): Subject | null => SUBJECT_LIST.find((s) => s.game.scene === scene)?.id ?? null;
