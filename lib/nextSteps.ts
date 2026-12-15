/** Picks the study steps for a topic from what the student's results say and what content exists for it. */
import type { TopicStrength } from "@/lib/strengths";

export type StepKind = "notes" | "match" | "hangman" | "gravity" | "markscheme" | "order" | "practise" | "tutor";

export interface Step {
  kind: StepKind;
  label: string;
  detail: string;
}

export interface TopicContent {
  terms: number;
  sequences: number;
  questions: number;
  hasNote: boolean;
  /** the same counts across the whole unit, used when the topic itself has little content */
  unit: { terms: number; sequences: number; questions: number };
}

const NO_CONTENT: TopicContent = { terms: 0, sequences: 0, questions: 0, hasNote: false, unit: { terms: 0, sequences: 0, questions: 0 } };

export function stepsFor(s: TopicStrength, c0?: TopicContent): Step[] {
  // A topic can have no content entry yet; treat it as empty so the page still shows the tutor step.
  let c = c0 ?? NO_CONTENT;
  const out: Step[] = [];
  const notes: Step = { kind: "notes", label: "Read the notes", detail: "A few minutes, then try the questions." };
  const terms: Step = { kind: "match", label: "Learn the key terms: play Match", detail: `${Math.min(c.terms, 6)} terms against the clock.` };
  const spell: Step = { kind: "hangman", label: "Recall the terms: Key Term Hangman", detail: "Read the definition, spell the term." };
  const marks: Step = { kind: "markscheme", label: "Learn what earns marks: Mark Scheme Match", detail: "Pick the marking points from real exam questions." };
  const seq: Step = { kind: "order", label: "Put the processes in order", detail: "Order the Steps for this topic." };
  const practise = (n: number): Step => ({ kind: "practise", label: `Practise ${n} exam questions`, detail: "Mark yourself honestly. It updates this page." });
  const tutor: Step = { kind: "tutor", label: "Ask the tutor to teach it", detail: "Get an explanation, then a question to try." };

  const q = c.questions || c.unit.questions;
  c = { ...c, terms: c.terms >= 4 ? c.terms : c.unit.terms, sequences: c.sequences || c.unit.sequences, questions: q };
  const canTerms = c.terms >= 4;
  const canMarks = c.questions >= 4;
  if (s.state === "none" || s.state === "thin") {
    if (c.hasNote) out.push(notes);
    if (canTerms) out.push(terms);
    if (c.questions) out.push(practise(5));
    out.push(tutor);
  } else if (s.state === "needs") {
    if (c.hasNote) out.push(notes);
    if (canTerms) out.push(terms);
    if (canMarks) out.push(marks);
    if (c.questions) out.push(practise(6));
    out.push(tutor);
  } else if (s.state === "getting") {
    if (c.questions) out.push(practise(6));
    if (canMarks) out.push(marks);
    if (c.sequences) out.push(seq);
    if (canTerms) out.push(spell);
    out.push(tutor);
  } else {
    if (canTerms) out.push(terms);
    if (c.questions) out.push(practise(4));
    if (c.sequences) out.push(seq);
  }
  return out.slice(0, 5);
}
