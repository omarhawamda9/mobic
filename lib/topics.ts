/**
 * The topic map: the spine that ties questions, terms, processes, games, notes and progress together.
 * Defined in content/topics/<subject>.json.
 */
import type { Subject } from "@/types/mobic";
import bio from "@/content/topics/aqa-biology.json";
import chem from "@/content/topics/aqa-chemistry.json";
import maths from "@/content/topics/edexcel-maths.json";
import phys from "@/content/topics/aqa-physics.json";
import fm from "@/content/topics/edexcel-further-maths.json";
import cs from "@/content/topics/ocr-computer-science.json";
import econ from "@/content/topics/aqa-economics.json";

export interface Topic {
  id: string;
  /** The specification number, e.g. "3.1.2" (Edexcel Maths and Further Maths use "Pure 2.3", "Core 4.1"). */
  code: string;
  asName?: string;
  optIn?: boolean;
  /** Code and title together. Matches the `topic` on exam questions. */
  name: string;
  /** The group it sits in, e.g. "3.1 Biological molecules". */
  unit: string;
  /** The first year it is taught: 12 or 13. */
  year: 12 | 13;
  /** Words that suggest a question belongs to this topic (used to place Blitz, Chess and tutor results). */
  keywords: string[];
  /** The coarse topic names the games and tutor use for the unit. */
  aliases: string[];
}

const ALL: Record<Subject, Topic[]> = {
  "aqa-biology": bio as Topic[],
  "aqa-chemistry": chem as Topic[],
  "edexcel-maths": maths as Topic[],
  "aqa-physics": phys as Topic[],
  "edexcel-further-maths": fm as Topic[],
  "ocr-computer-science": cs as Topic[],
  "aqa-economics": econ as Topic[],
};

/** Topics a student of this year has met (Year 13 students have met them all). */
export const topicsFor = (subject: Subject, year: 12 | 13 = 13): Topic[] => ALL[subject].filter((t) => t.year <= year);
export const allTopics = (subject: Subject): Topic[] => ALL[subject];
export const getTopic = (subject: Subject, id: string): Topic | undefined => ALL[subject].find((t) => t.id === id);

/** Topics grouped by unit, in specification order. */
export function unitsFor(subject: Subject, year: 12 | 13 = 13): { unit: string; topics: Topic[] }[] {
  const out: { unit: string; topics: Topic[] }[] = [];
  for (const t of topicsFor(subject, year)) {
    const last = out[out.length - 1];
    if (last && last.unit === t.unit) last.topics.push(t);
    else out.push({ unit: t.unit, topics: [t] });
  }
  return out;
}
/** The ids of every topic in the same unit as this one (including itself). */
export const siblingIds = (subject: Subject, id: string): string[] => {
  const t = getTopic(subject, id);
  return t ? ALL[subject].filter((x) => x.unit === t.unit).map((x) => x.id) : [];
};

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const score = (t: Topic, text: string) => t.keywords.reduce((n, k) => (text.includes(k.toLowerCase()) ? n + (k.length > 5 ? 2 : 1) : n), 0);

/**
 * Finds the topic for a result. `hint` is what the source calls it (a topic name, a specification number such as "3.4.2",
 * or a coarse Blitz topic); `body` is the question text, used to choose among the topics the hint allows.
 * Returns null when it cannot be placed with some confidence.
 */
export function resolveTopic(subject: Subject, hint: string | null | undefined, body = ""): string | null {
  const list = ALL[subject];
  const h = norm(hint ?? "");
  if (hint) {
    const exact = list.find((x) => x.id === hint || norm(x.name) === h || (x.asName && norm(x.asName) === h));
    if (exact) return exact.id;
  }
  let pool: Topic[] = [];
  if (hint) {
    // a specification number, e.g. "3.4.2 DNA and protein synthesis" or just "3.4"
    const num = /\b((?:Pure|Stats|Mech|Core|FP|Dec)\d*\s+\d+(?:\.\d+)?|\d+(?:\.\d+){1,3})(?![\d.]*\d)/.exec(hint)?.[1]?.trim();
    if (num) {
      const exactCode = list.find((x) => x.code.toLowerCase() === num.toLowerCase());
      if (exactCode) return exactCode.id;
      pool = list.filter((x) => x.code.toLowerCase().startsWith(num.toLowerCase() + "."));
    }
    if (!pool.length) pool = list.filter((x) => x.aliases.some((a) => norm(a) === h) || norm(x.unit) === h);
    if (!pool.length) pool = list.filter((x) => h.length > 4 && (norm(x.name).includes(h) || h.includes(norm(x.name))));
  }
  const text = (body + " " + (hint ?? "")).toLowerCase();
  const candidates = pool.length ? pool : list;
  let best: Topic | null = null;
  let bs = 0;
  for (const t of candidates) {
    const s = score(t, text);
    if (s > bs) {
      best = t;
      bs = s;
    }
  }
  if (best) return best.id;
  return pool.length === 1 ? pool[0].id : null;
}
