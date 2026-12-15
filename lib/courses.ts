import type { Subject } from "@/types/mobic";

/**
 * A course is one subject the student studies and the year they are in. The sidebar, dashboard and averages show only
 * the courses a student has added; the year belongs to the course (so Maths can be Year 13 while Physics is Year 12).
 */
export type CourseYear = 12 | 13;
export interface Course {
  subject: Subject;
  year: CourseYear;
}

export const COURSES_KEY = "mobic.courses.v1";

export const yearLabel = (y: CourseYear) => (y === 12 ? "Year 12 (AS)" : "Year 13 (A-Level)");

/** Saved courses, or null if the student has never chosen any. Invalid entries are dropped. */
export function readCourses(valid: readonly string[]): Course[] | null {
  try {
    const raw = window.localStorage.getItem(COURSES_KEY);
    if (raw === null) return null;
    const list: unknown = JSON.parse(raw);
    if (!Array.isArray(list)) return null;
    const seen = new Set<string>();
    const out: Course[] = [];
    for (const c of list as Partial<Course>[]) {
      if (!c || typeof c.subject !== "string" || !valid.includes(c.subject) || seen.has(c.subject)) continue;
      if (c.year !== 12 && c.year !== 13) continue;
      seen.add(c.subject);
      out.push({ subject: c.subject as Subject, year: c.year });
    }
    return out;
  } catch {
    return null;
  }
}

export function writeCourses(courses: Course[]): void {
  try {
    window.localStorage.setItem(COURSES_KEY, JSON.stringify(courses));
  } catch {
    /* storage blocked or full: the choice still applies for this visit */
  }
}

/**
 * First run after this feature shipped: build a sensible starting list for a student who already uses the app,
 * from the subject they had selected and any subject they have saved papers or chats in. A brand-new student gets [].
 */
export function seedFromHistory(args: {
  savedSubject?: unknown;
  savedYear?: unknown;
  papers: { subject?: unknown; year?: unknown; dateISO?: unknown }[];
  chats: { subject?: unknown }[];
  valid: readonly string[];
}): Course[] {
  const { savedSubject, savedYear, papers, chats, valid } = args;
  const subjects: string[] = [];
  const add = (s: unknown) => {
    if (typeof s === "string" && valid.includes(s) && !subjects.includes(s)) subjects.push(s);
  };
  add(savedSubject);
  papers.forEach((p) => add(p.subject));
  chats.forEach((c) => add(c.subject));
  return subjects.map((s) => {
    // the year of their most recent paper in that subject, else the year they had selected, else Year 13
    const latest = papers
      .filter((p) => p.subject === s && (p.year === 12 || p.year === 13))
      .sort((a, b) => String(b.dateISO ?? "").localeCompare(String(a.dateISO ?? "")))[0];
    const year: CourseYear = latest ? (latest.year as CourseYear) : s === savedSubject && (savedYear === 12 || savedYear === 13) ? savedYear : 13;
    return { subject: s as Subject, year };
  });
}
