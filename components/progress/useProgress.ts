"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { Subject } from "@/types/mobic";
import { readEvidence, readRatings, type Evidence, type Rating } from "@/lib/evidence";
import { computeStrengths, computeUnits, predictGrade, rank, type TopicStrength } from "@/lib/strengths";
import { allTopics, topicsFor } from "@/lib/topics";
import { loadGlossary, loadSequences } from "@/lib/gameContent";
import { loadQuestions } from "@/lib/content";
import { loadNote, readNotes, type Note } from "@/lib/notes";
import type { TreeCounts } from "./TopicTree";
import type { TopicContent } from "@/lib/nextSteps";

/** Everything the Progress, Notes and Topic pages need for one course, read on the client. */
export function useProgress(subject: Subject, year: 12 | 13, includeOptions = false) {
  const [evidence, setEvidence] = useState<Evidence[]>([]);
  const [ratings, setRatings] = useState<Record<string, Rating>>({});
  const [loaded, setLoaded] = useState<{ subject: Subject; content: Record<string, TopicContent>; notes: Record<string, Note> } | null>(null);
  // Content from another course is ignored, so switching course never pairs new strengths with old topics.
  const content = loaded && loaded.subject === subject ? loaded.content : null;
  const notes = loaded && loaded.subject === subject ? loaded.notes : null;
  const [readMap, setReadMap] = useState<Record<string, string>>({});
  const [terms, setTerms] = useState<{ term: string; definition: string; topic?: string }[]>([]);

  const refresh = useCallback(() => {
    setEvidence(readEvidence(subject));
    setRatings(readRatings());
    setReadMap(readNotes());
  }, [subject]);
  useEffect(refresh, [refresh]);

  useEffect(() => {
    let live = true;
    const topics = allTopics(subject);
    Promise.all([loadGlossary(subject), loadSequences(subject), loadQuestions(subject), Promise.all(topics.map((t) => loadNote(subject, t.id)))]).then(([g, s, q, n]) => {
      if (!live) return;
      const nm: Record<string, Note> = {};
      topics.forEach((t, i) => (nm[t.id] = n[i]));
      const c: Record<string, TopicContent> = {};
      for (const t of topics) {
        const sib = new Set(topics.filter((x) => x.unit === t.unit).map((x) => x.id));
        const sibNames = new Set(topics.filter((x) => x.unit === t.unit).map((x) => x.name));
        c[t.id] = {
          terms: g.filter((x) => x.topic === t.id).length,
          sequences: s.filter((x) => x.topic === t.id).length,
          questions: q.filter((x) => x.topic === t.name).length,
          hasNote: nm[t.id].status !== "blank",
          unit: {
            terms: g.filter((x) => x.topic && sib.has(x.topic)).length,
            sequences: s.filter((x) => x.topic && sib.has(x.topic)).length,
            questions: q.filter((x) => sibNames.has(x.topic)).length,
          },
        };
      }
      setTerms(g);
      setLoaded({ subject, content: c, notes: nm });
    });
    return () => {
      live = false;
    };
  }, [subject]);

  const strengths: TopicStrength[] = useMemo(() => computeStrengths(subject, year, evidence, ratings, Date.now(), includeOptions), [subject, year, evidence, ratings, includeOptions]);
  const ranked = useMemo(() => rank(strengths), [strengths]);
  const grade = useMemo(() => predictGrade(subject, strengths, evidence), [subject, strengths, evidence]);
  const units = useMemo(() => computeUnits(strengths, evidence), [strengths, evidence]);
  const counts = useMemo(() => {
    const out: Record<string, TreeCounts> = {};
    if (content && notes) for (const t of allTopics(subject)) out[t.id] = { questions: content[t.id]?.questions ?? 0, notes: notes[t.id]?.status !== "blank", read: !!readMap[`${subject}:${t.id}`] };
    return out;
  }, [content, notes, readMap, subject]);
  return { evidence, ratings, strengths, ranked, units, counts, grade, content, notes, terms, refresh, topics: topicsFor(subject, year) };
}
