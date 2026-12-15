/** Question banks load on demand: one JSON chunk per subject, fetched only when that subject's papers are opened. */
import type { Subject } from "@/types/mobic";
import type { ExamQuestion } from "@/types/exam";

export type PaperQuestion = ExamQuestion & { papers?: ("Paper 1" | "Paper 2" | "Paper 3")[] };

const cache = new Map<Subject, PaperQuestion[]>();

export async function loadQuestions(subject: Subject): Promise<PaperQuestion[]> {
  const hit = cache.get(subject);
  if (hit) return hit;
  const mod = await import(`@/content/questions/${subject}.json`);
  const list = (mod.default ?? mod) as PaperQuestion[];
  cache.set(subject, list);
  return list;
}
