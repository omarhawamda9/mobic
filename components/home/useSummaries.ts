"use client";
import { useEffect, useState } from "react";
import type { Subject } from "@/types/mobic";
import { readEvidence, readRatings } from "@/lib/evidence";
import { computeStrengths, predictGrade, rank } from "@/lib/strengths";
import { readTarget } from "@/lib/practice";

export interface CourseSummary {
  subject: Subject;
  year: 12 | 13;
  /** share of topics with any result, 0..1 */
  coverage: number;
  started: number;
  total: number;
  /** pooled strength 0..100 across topics that have a score, or null */
  pct: number | null;
  grade: string | null;
  target: string | null;
  next: { id: string; name: string } | null;
  results: number;
}

/** Per-course numbers for the dashboard, read on the client. */
export function useSummaries(courses: { subject: Subject; year: 12 | 13 }[], tick: unknown) {
  const [out, setOut] = useState<CourseSummary[]>([]);
  const [week, setWeek] = useState<number[]>([0, 0, 0, 0, 0, 0, 0]);
  useEffect(() => {
    const ratings = readRatings();
    const days = [0, 0, 0, 0, 0, 0, 0];
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const list = courses.map((c) => {
      const ev = readEvidence(c.subject);
      for (const e of ev) {
        const d = Math.floor((today.getTime() - new Date(new Date(e.t).setHours(0, 0, 0, 0)).getTime()) / 86400000);
        if (d >= 0 && d < 7) days[6 - d]++;
      }
      const st = computeStrengths(c.subject, c.year, ev, ratings);
      const scored = st.filter((s) => s.pct !== null);
      const pct = scored.length ? Math.round(scored.reduce((a, s) => a + (s.pct as number), 0) / scored.length) : null;
      const g = predictGrade(c.subject, st, ev);
      const top = rank(st).find((s) => s.state !== "strong" || s.due);
      const started = st.filter((s) => s.n > 0).length;
      return {
        subject: c.subject, year: c.year, coverage: st.length ? started / st.length : 0, started, total: st.length, pct,
        grade: g.ready ? g.range : null, target: readTarget(c.subject), next: top ? { id: top.topic.id, name: top.topic.name } : null, results: ev.length,
      } satisfies CourseSummary;
    });
    setOut(list);
    setWeek(days);
  }, [courses, tick]);
  return { summaries: out, week };
}
