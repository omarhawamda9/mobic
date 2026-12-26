"use client";
import More from "@/components/site/More";
import { usePathname } from "next/navigation";

import VideoWalkthrough from "@/components/VideoWalkthrough";
import LegalLinks from "@/components/LegalLinks";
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

export type StartAt = "chat" | "practice" | "home";

const STARTS: { id: StartAt; title: string; body: string }[] = [
  { id: "chat", title: "Ask the tutor", body: "Paste a question or a photo of your working and get it marked against the mark scheme." },
  { id: "practice", title: "Practise a topic", body: "Answer exam questions one at a time. Every answer you mark feeds your progress." },
  { id: "home", title: "Look around first", body: "Home shows your courses and what to do next." },
];

const Chevron = () => (
  <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-[color:var(--m-faint)]">
    <path d="m9 6 6 6-6 6" />
  </svg>
);

/**
 * First-run setup: a full-page, three-step flow that asks for a name, then the courses (and the year for each),
 * then lets the student choose where to start. It follows the app's theme. The name can be skipped; at least one course is needed.
 */
export default function Onboarding({
  options,
  destination, initialCourses = [],
  onDone,
}: {
  options: OnboardingOption[];
  destination?: "chess" | "study";
  initialCourses?: Course[];
  onDone: (result: { name: string; courses: Course[]; start: StartAt }) => void;
}) {
  const path = usePathname();
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [picked, setPicked] = useState<Course[]>(initialCourses);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const cleaned = name.trim().replace(/\s+/g, " ");

  // Move focus to the new step so keyboard and screen-reader users land at its start. On a touch screen the name box is not
  // focused for them: the keyboard would cover half of the first screen before they have read it.
  useEffect(() => {
    const touch = window.matchMedia("(pointer: coarse)").matches;
    if (step === 0 && !touch) inputRef.current?.focus({ preventScroll: true });
    else headingRef.current?.focus({ preventScroll: true });
  }, [step]);

  const toggle = (id: Subject) =>
    setPicked((list) => (list.some((c) => c.subject === id) ? list.filter((c) => c.subject !== id) : [...list, { subject: id, year: 13 }]));
  const setYear = (id: Subject, year: CourseYear) => setPicked((list) => list.map((c) => (c.subject === id ? { ...c, year } : c)));

  const submitName = (e: FormEvent) => {
    e.preventDefault();
    if (!cleaned) return;
    if (destination === "chess") finish("home");
    else setStep(1);
  };
  const finish = (start: StartAt) =>
    onDone({ name: cleaned, courses: options.filter((o) => picked.some((c) => c.subject === o.id)).map((o) => picked.find((c) => c.subject === o.id)!), start });

  const primary = "btn-chunk !min-h-12 !px-6 !text-base disabled:cursor-not-allowed disabled:opacity-50 flex-1 sm:flex-none";
  const quiet = "min-h-12 rounded-xl px-4 text-[15px] font-semibold text-[color:var(--m-muted)] transition hover:bg-[color:var(--m-track)] hover:text-[color:var(--m-heading)]";
  const h1 = "text-[1.75rem] font-semibold leading-tight text-[color:var(--m-heading)] outline-none sm:text-4xl";
  const lead = "mt-3 max-w-xl text-base leading-relaxed text-[color:var(--m-muted)]";
  const bar = (step === 0 ? "sticky bottom-0 z-10 " : "") + "-mx-5 mt-auto flex items-center gap-2 border-t border-[color:var(--m-divider)] bg-[color:var(--m-canvas)] px-5 pb-[max(0.75rem,var(--sab))] pt-3 sm:-mx-10 sm:mt-6 sm:flex-wrap sm:gap-3 sm:border-0 sm:px-10 sm:pb-4";

  return (
    <div className="fixed inset-0 z-[70] overflow-y-auto overscroll-contain bg-[color:var(--m-canvas)] print:hidden" data-onboarding={step}>
      <div role="dialog" aria-modal="true" aria-labelledby="ob-title" className="mx-auto flex min-h-full w-full max-w-3xl flex-col px-5 pt-[max(1.25rem,var(--sat))] sm:px-10 sm:py-10">
        {/* Brand and progress */}
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-2 font-display text-xl font-semibold tracking-tight text-[color:var(--m-heading)]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icons/mobic-mark.svg" alt="" width="32" height="28" className="shrink-0" />
            <span>Mobic <span className="text-[color:var(--m-accent-text)]">AI</span></span>
          </span>
          {path !== "/" && <More />}
          <p className="text-sm font-semibold text-[color:var(--m-muted)]" aria-live="polite">
            Step {step + 1} of {STEPS.length}
          </p>
        </div>
        <div className="mt-3 flex gap-2" aria-hidden>
          {STEPS.map((s, i) => (
            <span key={s} className="h-1 flex-1 rounded-full transition-colors duration-300" style={{ background: i <= step ? "rgb(var(--m-primary-rgb))" : "var(--m-track)" }} />
          ))}
        </div>

        <div className="setup-step m-fade flex flex-1 flex-col pt-8 sm:justify-center sm:py-10" key={step}>
          <div className="setup-video mb-6 shrink-0 sm:mb-8"><VideoWalkthrough /></div>
          {step === 0 && (
            <form onSubmit={submitName} className="flex flex-1 flex-col sm:block sm:flex-none">
              <div>
                <h1 id="ob-title" ref={headingRef} tabIndex={-1} className={h1}>
                  <label htmlFor="ob-name">What should we call you?</label>
                </h1>
                <p className={lead}>Mobic AI marks your answers and shows you what to revise next. Your name is only used to greet you, and it stays on this device.</p>
                <input
                  ref={inputRef}
                  id="ob-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value.replace(/\p{L}/u, letter => letter.toUpperCase()))}
                  maxLength={MAX_NAME_LENGTH}
                  autoComplete="given-name"
                  autoCapitalize="sentences"
                  spellCheck={false}
                  enterKeyHint="next"
                  placeholder="Your first name"
                  className="mt-6 block h-12 w-full max-w-lg rounded-xl border border-[color:var(--m-field)] bg-[color:var(--m-surface)] px-4 text-lg text-[color:var(--m-heading)] outline-none transition placeholder:text-[color:var(--m-faint)] focus:border-primary sm:mt-8 sm:h-14 sm:px-4 sm:text-lg"
                />
                <div className="mt-3"><LegalLinks /></div>
              </div>
              <div className={bar}>
                <button type="submit" className={primary} disabled={!cleaned}>
                  {destination === "chess" ? "Continue to chess" : "Continue"}
                </button>
                <button type="button" className={`${quiet} max-sm:order-first`} onClick={() => destination === "chess" ? finish("home") : setStep(1)}>
                  Skip
                </button>
              </div>
            </form>
          )}

          {step === 1 && (
            <div className="flex flex-1 flex-col sm:block sm:flex-none">
              <div>
                <p className="text-sm font-semibold text-[color:var(--m-accent-text)]">{cleaned ? `Nice to meet you, ${cleaned}` : "Your courses"}</p>
                <h1 id="ob-title" ref={headingRef} tabIndex={-1} className={`mt-1 ${h1}`}>
                  Which courses do you study?
                </h1>
                <p className={lead}>Pick every course you want to revise and say which year you are in. You can change this any time in Settings.</p>

                <ul className="mt-6 grid gap-2 pb-4 sm:mt-8 sm:grid-cols-2 sm:items-start sm:gap-3">
                  {options.map((o) => {
                    const course = picked.find((c) => c.subject === o.id);
                    return (
                      <li key={o.id} className="rounded-xl border border-[color:var(--m-border)] p-2.5 transition-colors sm:p-3" style={{ background: course ? tint(o.colour, 10) : "var(--m-surface)", borderColor: course ? o.colour : undefined }}>
                        <button type="button" onClick={() => toggle(o.id)} aria-pressed={!!course} className="flex min-h-12 w-full items-center gap-3 rounded-xl px-1 text-left">
                          <span
                            aria-hidden
                            className="grid h-6 w-6 shrink-0 place-items-center rounded-lg border text-sm font-bold"
                            style={{ borderColor: course ? "rgb(var(--m-primary-rgb))" : "var(--m-field)", background: course ? "rgb(var(--m-primary-rgb))" : "transparent", color: "#fff" }}
                          >
                            {course ? "✓" : ""}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-base font-semibold leading-tight text-[color:var(--m-heading)]">{o.name}</span>
                            <span className="block text-sm text-[color:var(--m-muted)]">{o.code}</span>
                          </span>
                          <span aria-hidden className="h-3 w-3 shrink-0 rounded-full" style={{ background: o.colour }} />
                        </button>
                        {course && (
                          <div role="group" aria-label={`Which year are you in for ${o.name}?`} className="mb-1 mt-2 flex gap-2">
                            {([12, 13] as CourseYear[]).map((y) => (
                              <button
                                key={y}
                                type="button"
                                aria-pressed={course.year === y}
                                onClick={() => setYear(o.id, y)}
                                className={`min-h-11 flex-1 rounded-lg px-2 text-sm font-medium transition ${course.year === y ? "bg-primary text-white" : "bg-[color:var(--m-track)] text-[color:var(--m-heading)] hover:brightness-95"}`}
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
              </div>

              <div className={`${bar} flex-wrap`}>
                <p role="status" className="basis-full text-[13px] text-[color:var(--m-muted)] empty:hidden sm:mb-1">
                  {picked.length === 0 ? "Choose at least one course to continue." : ""}
                </p>
                <button type="button" className={primary} disabled={picked.length === 0} onClick={() => destination ? finish("home") : setStep(2)}>
                  {picked.length > 1 ? `Continue with ${picked.length} courses` : "Continue"}
                </button>
                <button type="button" className={`${quiet} max-sm:order-first`} onClick={() => setStep(0)}>
                  Back
                </button>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="flex flex-1 flex-col sm:block sm:flex-none">
              <div>
                <h1 id="ob-title" ref={headingRef} tabIndex={-1} className={h1}>
                  {cleaned ? `You're ready, ${cleaned}.` : "You're ready."}
                </h1>
                <p className={lead}>Where do you want to start?</p>
                <ul className="mt-6 divide-y divide-[color:var(--m-border)] border-y border-[color:var(--m-border)] sm:mt-8">
                  {STARTS.map((t) => (
                    <li key={t.id}>
                      <button type="button" onClick={() => finish(t.id)} className="flex min-h-16 w-full items-center gap-4 rounded-xl px-3 py-4 text-left transition-colors hover:bg-[color:var(--m-surface)]">
                        <span className="min-w-0 flex-1">
                          <span className="block text-lg font-semibold text-[color:var(--m-heading)]">{t.title}</span>
                          <span className="block text-[15px] text-[color:var(--m-text)]">{t.body}</span>
                        </span>
                        <Chevron />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
              <div className={bar}>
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
