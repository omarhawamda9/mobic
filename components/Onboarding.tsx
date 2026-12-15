"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Subject } from "@/types/mobic";
import { yearLabel, type Course, type CourseYear } from "@/lib/courses";

export interface OnboardingOption {
  id: Subject;
  name: string;
  code: string;
  /** Subject identity colour. */
  colour: string;
}

export const NAME_KEY = "mobic_student_name";
export const MAX_NAME_LENGTH = 24;

const tint = (c: string, pct: number) => `color-mix(in srgb, ${c} ${pct}%, var(--m-canvas))`;

const STEPS = ["Your name", "Your courses", "Ready"] as const;

const TIPS: { title: string; body: string }[] = [
  { title: "Ask the tutor", body: "Paste a question or a photo of your working and get it marked against the mark scheme." },
  { title: "Practise a topic", body: "Answer exam questions one at a time. Every answer you mark feeds your progress." },
  { title: "See where to work", body: "Progress shows your strongest and weakest topics and a first grade estimate." },
];

/**
 * First-run setup: a full-page, three-step flow that asks for a name, then the courses (and the year for each),
 * then says what to do first. It follows the app's theme. The name can be skipped; at least one course is needed.
 */
export default function Onboarding({
  options,
  onDone,
}: {
  options: OnboardingOption[];
  onDone: (result: { name: string; courses: Course[] }) => void;
}) {
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [picked, setPicked] = useState<Course[]>([]);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const cleaned = name.trim().replace(/\s+/g, " ");

  // Move focus to the new step so keyboard and screen-reader users land at its start.
  useEffect(() => {
    if (step === 0) inputRef.current?.focus({ preventScroll: true });
    else headingRef.current?.focus({ preventScroll: true });
  }, [step]);

  const toggle = (id: Subject) =>
    setPicked((list) => (list.some((c) => c.subject === id) ? list.filter((c) => c.subject !== id) : [...list, { subject: id, year: 13 }]));
  const setYear = (id: Subject, year: CourseYear) => setPicked((list) => list.map((c) => (c.subject === id ? { ...c, year } : c)));

  const submitName = (e: FormEvent) => {
    e.preventDefault();
    setStep(1);
  };
  const finish = () => onDone({ name: cleaned, courses: options.filter((o) => picked.some((c) => c.subject === o.id)).map((o) => picked.find((c) => c.subject === o.id)!) });

  const primary = "btn-chunk !min-h-12 !px-7 !text-base disabled:cursor-not-allowed disabled:opacity-50";
  const quiet = "min-h-12 rounded-full px-5 text-[15px] font-semibold text-[color:var(--m-muted)] transition hover:bg-[color:var(--m-track)] hover:text-[color:var(--m-heading)]";

  return (
    <div className="fixed inset-0 z-[70] overflow-y-auto bg-[color:var(--m-canvas)] print:hidden" data-onboarding="">
      <div role="dialog" aria-modal="true" aria-labelledby="ob-title" className="mx-auto flex min-h-full w-full max-w-3xl flex-col px-5 py-6 sm:px-10 sm:py-10">
        {/* Brand and progress */}
        <div className="flex items-center justify-between gap-4">
          <span className="font-display text-xl font-semibold tracking-tight text-[color:var(--m-heading)]">
            Mobic <span className="text-[color:var(--m-accent-text)]">AI</span>
          </span>
          <p className="text-sm font-semibold text-[color:var(--m-muted)]" aria-live="polite">
            Step {step + 1} of {STEPS.length}
          </p>
        </div>
        <div className="mt-4 flex gap-2" aria-hidden>
          {STEPS.map((s, i) => (
            <span key={s} className="h-1.5 flex-1 rounded-full transition-colors duration-300" style={{ background: i <= step ? "rgb(var(--m-primary-rgb))" : "var(--m-track)" }} />
          ))}
        </div>

        {/* Step content */}
        <div className="m-fade flex flex-1 flex-col justify-center py-10 sm:py-14" key={step}>
          {step === 0 && (
            <form onSubmit={submitName}>
              <p className="text-sm font-semibold text-[color:var(--m-accent-text)]">Welcome</p>
              <h1 id="ob-title" ref={headingRef} tabIndex={-1} className="mt-2 text-4xl font-bold leading-tight text-[color:var(--m-heading)] outline-none sm:text-5xl">
                <label htmlFor="ob-name">What should we call you?</label>
              </h1>
              <p className="mt-3 max-w-xl text-lg text-[color:var(--m-text)]">
                Mobic AI is a revision tutor for your A-Levels: marked answers, exam questions and a clear picture of what to revise next. We use your name to greet you, and it stays on this device.
              </p>
              <input
                ref={inputRef}
                id="ob-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={MAX_NAME_LENGTH}
                autoComplete="given-name"
                autoCapitalize="words"
                spellCheck={false}
                enterKeyHint="next"
                placeholder="Your first name"
                className="mt-8 block h-16 w-full max-w-lg rounded-2xl border-2 border-[color:var(--m-field)] bg-[color:var(--m-surface)] px-5 text-xl text-[color:var(--m-heading)] outline-none transition placeholder:text-[color:var(--m-faint)] focus:border-primary"
              />
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <button type="submit" className={primary} disabled={!cleaned}>
                  Continue
                </button>
                <button type="button" className={quiet} onClick={() => setStep(1)}>
                  Skip for now
                </button>
              </div>
            </form>
          )}

          {step === 1 && (
            <div>
              <p className="text-sm font-semibold text-[color:var(--m-accent-text)]">{cleaned ? `Nice to meet you, ${cleaned}` : "Your courses"}</p>
              <h1 id="ob-title" ref={headingRef} tabIndex={-1} className="mt-2 text-4xl font-bold leading-tight text-[color:var(--m-heading)] outline-none sm:text-5xl">
                Which courses do you study?
              </h1>
              <p className="mt-3 max-w-xl text-lg text-[color:var(--m-text)]">Pick every course you want to revise, then say which year you are in for each. You can change this any time in Settings.</p>

              <ul className="mt-8 grid gap-3 sm:grid-cols-2">
                {options.map((o) => {
                  const course = picked.find((c) => c.subject === o.id);
                  return (
                    <li key={o.id} className="rounded-3xl p-4 transition-colors" style={{ background: course ? tint(o.colour, 16) : "var(--m-surface)" }}>
                      <button
                        type="button"
                        onClick={() => toggle(o.id)}
                        aria-pressed={!!course}
                        className="flex min-h-12 w-full items-center gap-3 rounded-2xl text-left"
                      >
                        <span
                          aria-hidden
                          className="grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 text-sm font-bold"
                          style={{ borderColor: course ? "rgb(var(--m-primary-rgb))" : "var(--m-field)", background: course ? "rgb(var(--m-primary-rgb))" : "transparent", color: "#fff" }}
                        >
                          {course ? "✓" : ""}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-lg font-bold leading-tight text-[color:var(--m-heading)]">{o.name}</span>
                          <span className="block text-sm text-[color:var(--m-muted)]">{o.code}</span>
                        </span>
                        <span aria-hidden className="h-3 w-3 shrink-0 rounded-full" style={{ background: o.colour }} />
                      </button>
                      {course && (
                        <div role="group" aria-label={`Which year are you in for ${o.name}?`} className="mt-3 flex flex-wrap gap-2">
                          {([12, 13] as CourseYear[]).map((y) => (
                            <button
                              key={y}
                              type="button"
                              aria-pressed={course.year === y}
                              onClick={() => setYear(o.id, y)}
                              className={`min-h-11 rounded-full px-4 text-sm font-semibold transition ${course.year === y ? "bg-primary text-white" : "bg-[color:var(--m-track)] text-[color:var(--m-heading)] hover:brightness-95"}`}
                            >
                              {yearLabel(y)}
                            </button>
                          ))}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>

              {/* Stays in view so Continue is never below the fold, however many courses are open. */}
              <div className="sticky bottom-0 -mx-5 mt-6 bg-[color:var(--m-canvas)] px-5 pb-4 pt-3 sm:-mx-10 sm:px-10">
                <p role="status" className="min-h-6 text-sm text-[color:var(--m-muted)]">
                  {picked.length === 0 ? "Choose at least one course to continue." : `${picked.length} ${picked.length === 1 ? "course" : "courses"} chosen.`}
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-3">
                  <button type="button" className={primary} disabled={picked.length === 0} onClick={() => setStep(2)}>
                    Continue
                  </button>
                  <button type="button" className={quiet} onClick={() => setStep(0)}>
                    Back
                  </button>
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div>
              <p className="text-sm font-semibold text-[color:var(--m-accent-text)]">All set</p>
              <h1 id="ob-title" ref={headingRef} tabIndex={-1} className="mt-2 text-4xl font-bold leading-tight text-[color:var(--m-heading)] outline-none sm:text-5xl">
                {cleaned ? `You're ready, ${cleaned}.` : "You're ready."}
              </h1>
              <p className="mt-3 max-w-xl text-lg text-[color:var(--m-text)]">Here is how most students start.</p>
              <ol className="mt-8 divide-y divide-[color:var(--m-border)] border-y border-[color:var(--m-border)]">
                {TIPS.map((t, i) => (
                  <li key={t.title} className="flex items-start gap-4 py-4">
                    <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[color:var(--m-track)] text-base font-bold text-[color:var(--m-heading)]">
                      {i + 1}
                    </span>
                    <span>
                      <span className="block text-lg font-bold text-[color:var(--m-heading)]">{t.title}</span>
                      <span className="block text-[15px] text-[color:var(--m-text)]">{t.body}</span>
                    </span>
                  </li>
                ))}
              </ol>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <button type="button" className={primary} onClick={finish}>
                  Start revising
                </button>
                <button type="button" className={quiet} onClick={() => setStep(1)}>
                  Back
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
