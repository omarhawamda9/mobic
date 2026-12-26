"use client";

import { useRef, useState } from "react";
import Md from "@/components/games/Md";
import { writeRating, type Rating } from "@/lib/evidence";
import { NOTE_LABEL, setNoteRead } from "@/lib/notes";
import { stepsFor } from "@/lib/nextSteps";
import { why } from "@/lib/strengths";
import { getTopic } from "@/lib/topics";
import type { Subject } from "@/types/mobic";
import { StateText, StrengthBar, type ProgressActions } from "./ProgressView";
import { useProgress } from "./useProgress";

const RATINGS: { id: Rating; label: string }[] = [
  { id: "shaky", label: "Shaky" },
  { id: "ok", label: "OK" },
  { id: "confident", label: "Confident" },
];

export default function TopicPage({ subject, year, topicId, from, onBack, actions, embedded = false, onChange }: { subject: Subject; year: 12 | 13; topicId: string; from: "progress" | "notes"; onBack: () => void; actions: ProgressActions; embedded?: boolean; onChange?: () => void }) {
  const { strengths, content, notes, terms, refresh, counts } = useProgress(subject, year, true);
  const noteRef = useRef<HTMLDivElement>(null);
  const topic = getTopic(subject, topicId);
  const s = strengths.find((x) => x.topic.id === topicId);
  const [saidSaved, setSaid] = useState("");
  if (!topic)
    return (
      <div className="m-page space-y-3">
        <h1 className="text-2xl font-bold text-[color:var(--m-heading)]">That topic isn't in this course</h1>
        <button type="button" onClick={onBack} className="min-h-11 rounded-xl border-2 border-[color:var(--m-field)] px-4 text-sm font-semibold text-[color:var(--m-text)]">
          Go back
        </button>
      </div>
    );
  if (!s) return null;

  const note = notes?.[topicId];
  const steps = content ? stepsFor(s, content[topicId]) : [];
  const topicTerms = terms.filter((t) => t.topic === topicId);
  const rule = "border-[color:var(--m-border)]";

  const rate = (r: Rating) => {
    writeRating(subject, topicId, s.rating === r ? null : r);
    setSaid(s.rating === r ? "Rating cleared." : `Saved: you feel ${r === "ok" ? "OK" : r} about this topic.`);
    refresh();
  };

  const stepsPanel = (
      <div className={`min-w-0 space-y-6 print:hidden ${embedded ? "" : "m-detail-side"}`}>
      <section aria-labelledby="tp-where" className="max-w-3xl rounded-2xl bg-[color:var(--m-surface)] px-5 py-5">
        <h2 id="tp-where" className="text-sm font-semibold text-[color:var(--m-muted)]">
          Where you are
        </h2>
        <p className="mt-1 text-xl">
          <StateText s={s} />
          {s.pct !== null && <span className="ml-2 tabular-nums text-[color:var(--m-muted)]">{s.pct}%</span>}
        </p>
        <div className="mt-2 max-w-sm">
          <StrengthBar s={s} />
        </div>
        <p className="mt-2 text-[15px] text-[color:var(--m-text)]">{why(s)}</p>
        {s.mismatch === "under" && <p className="mt-1 text-sm text-[color:var(--m-muted)]">You said this feels shaky, but your results are strong. Nice work.</p>}

        <fieldset className="mt-4">
          <legend className="text-sm font-semibold text-[color:var(--m-muted)]">How do you feel about this topic?</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {RATINGS.map((r) => (
              <button
                key={r.id}
                onClick={() => rate(r.id)}
                aria-pressed={s.rating === r.id}
                className={`min-h-11 rounded-full px-4 text-sm font-medium ${s.rating === r.id ? "bg-primary text-white" : "bg-[color:var(--m-track)] text-[color:var(--m-heading)] hover:brightness-95"}`}
              >
                {r.label}
              </button>
            ))}
          </div>
          <p role="status" className="mt-1 min-h-[1.25rem] text-xs text-[color:var(--m-muted)]">
            {saidSaved}
          </p>
        </fieldset>
      </section>

      <section aria-labelledby="tp-steps">
        <h2 id="tp-steps" className="mb-1 m-section-title">
          Next steps
        </h2>
        {!content ? (
          <p role="status" className="m-loading text-[15px] text-[color:var(--m-muted)]">
            Loading activities…
          </p>
        ) : (
          <ol className={`divide-y border-y ${rule} divide-[color:var(--m-border)]`}>
            {steps.map((st, i) => (
              <li key={st.kind} className="flex flex-wrap items-center gap-x-6 gap-y-2 py-3.5">
                <span className="w-5 shrink-0 text-sm font-semibold tabular-nums text-[color:var(--m-muted)]" aria-hidden>
                  {i + 1}
                </span>
                <div className="min-w-0 flex-1 basis-56">
                  <p className="font-semibold leading-snug text-[color:var(--m-heading)]">{st.label}</p>
                  <p className="text-sm text-[color:var(--m-muted)]">{st.detail}</p>
                </div>
                {st.kind === "notes" ? (
                  <a href="#tp-notes" className="inline-flex min-h-11 items-center rounded-xl bg-[color:var(--m-track)] px-4 text-sm font-semibold hover:brightness-95">
                    Jump to notes
                  </a>
                ) : (
                  <button onClick={() => actions.onStep(st.kind, topicId)} className="btn-chunk shrink-0 !px-4 !py-2 !text-sm" aria-label={`${st.label}: start`}>
                    Start
                  </button>
                )}
              </li>
            ))}
          </ol>
        )}
      </section>

      </div>
  );
  const reading = (
      <div className={`min-w-0 space-y-8 ${embedded ? "" : "m-detail-content"}`}>
      <section id="tp-notes" aria-labelledby="tp-notes-h" className="scroll-mt-4">
        <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="tp-notes-h" className="m-section-title">
            Revision notes
          </h2>
          {note && note.status !== "blank" && (
            <span className="text-sm text-[color:var(--m-muted)]">
              {note.status === "reviewed" ? NOTE_LABEL.reviewed : NOTE_LABEL[note.status]}
            </span>
          )}
        </div>
        {!note ? (
          <p role="status" className="m-loading border-y py-4 text-[15px] text-[color:var(--m-muted)] border-[color:var(--m-border)]">
            Loading notes…
          </p>
        ) : note.status === "blank" ? (
          <div className={`border-y py-5 ${rule}`}>
            <p className="font-semibold text-[color:var(--m-heading)]">Notes for this topic are on the way.</p>
            <p className="mt-1 text-[15px] text-[color:var(--m-text)]">In the meantime, the key terms and next steps on this page cover the essentials. You can also ask the tutor to teach it.</p>
            <button onClick={() => actions.onStep("tutor", topicId)} className="mt-3 inline-flex min-h-11 items-center rounded-full bg-[color:var(--m-track)] px-4 text-sm font-semibold hover:brightness-95">
              Ask the tutor to teach this topic
            </button>
          </div>
        ) : (
          <div className={`border-y py-5 text-[16px] ${rule}`}>
            {(note.writtenBy || note.reviewedBy || note.updated) && (
              <p className="mb-3 text-sm text-[color:var(--m-muted)]">
                {note.writtenBy && <>Written by <strong className="font-semibold text-[color:var(--m-text)]">{note.writtenBy}</strong>. </>}
                {note.reviewedBy && <>Reviewed by <strong className="font-semibold text-[color:var(--m-text)]">{note.reviewedBy}</strong>. </>}
                {note.updated && <>Updated {note.updated}.</>}
              </p>
            )}
            {note.status === "draft" && <p className="mb-3 text-sm font-semibold text-[color:var(--m-muted)]">Draft: not yet checked by a teacher.</p>}
            <div ref={noteRef}>
              <Md className="m-reading">{note.body}</Md>
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-2 print:hidden">
              <button
                onClick={() => {
                  const sel = window.getSelection()?.toString().trim();
                  const inNote = sel && noteRef.current?.contains(window.getSelection()?.anchorNode ?? null);
                  actions.onAsk(
                    inNote
                      ? `I'm revising "${topic.name}". Help me understand this part of my notes, with a simple example:\n\n"${sel!.slice(0, 600)}"`
                      : `I'm reading my revision notes on "${topic.name}". Help me understand the trickiest parts, then ask me one exam-style question on it.`,
                  );
                }}
                className="btn-chunk !px-4 !py-2 !text-sm"
              >
                Help me understand
              </button>
              <button
                onClick={() => {
                  setNoteRead(subject, topicId, !counts[topicId]?.read);
                  refresh();
                  onChange?.();
                }}
                aria-pressed={!!counts[topicId]?.read}
                className="inline-flex min-h-11 items-center rounded-xl bg-[color:var(--m-track)] px-4 text-sm font-semibold hover:brightness-95"
              >
                {counts[topicId]?.read ? "✓ Read" : "Mark as read"}
              </button>
              <button onClick={() => window.print()} className="inline-flex min-h-11 items-center rounded-xl bg-[color:var(--m-track)] px-4 text-sm font-semibold hover:brightness-95">
                Download PDF
              </button>
            </div>
            <p className="mt-2 text-xs text-[color:var(--m-muted)] print:hidden">Select a sentence first and "Help me understand" will explain just that part.</p>
          </div>
        )}
      </section>

      {topicTerms.length > 0 && (
        <section aria-labelledby="tp-terms" className="print:hidden">
          <h2 id="tp-terms" className="mb-1 m-section-title">
            Key terms
          </h2>
          <dl className={`divide-y border-y ${rule} divide-[color:var(--m-border)]`}>
            {topicTerms.map((t) => (
              <div key={t.term} className="py-3">
                <dt className="font-semibold text-[color:var(--m-heading)]">{t.term}</dt>
                <dd className="mt-0.5 text-[15px] text-[color:var(--m-text)]">{t.definition}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      </div>
  );

  return (
    <div className={embedded ? "grid grid-cols-1 gap-y-6" : "m-page m-detail grid grid-cols-1 gap-y-8"}>
      <div className="min-w-0">
        {!embedded && <button onClick={onBack} className="-ml-2 min-h-11 px-2 text-sm font-semibold text-[color:var(--m-accent-text)] underline underline-offset-4 hover:no-underline">
          &larr; Back to {from === "notes" ? "Notes" : "Progress"}
        </button>}
        {embedded ? <h2 className="m-title">{topic.name}</h2> : <h1 className="mt-1 m-title">{topic.name}</h1>}
        <p className="mt-1 text-sm text-[color:var(--m-muted)]">{topic.unit} · {topic.year === 12 ? "Year 12 and Year 13" : "Year 13"}</p>
      </div>

      {from === "notes" ? <>{reading}{stepsPanel}</> : <>{stepsPanel}{reading}</>}
    </div>
  );
}
