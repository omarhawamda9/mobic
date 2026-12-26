"use client";
import More from "@/components/site/More";

import { useEffect, useRef, useState } from "react";
import type { Subject } from "@/types/mobic";
import { yearLabel, type Course, type CourseYear } from "@/lib/courses";

export interface CourseOption {
  id: Subject;
  name: string;
  code: string;
  /** Subject identity colour, shown as a small dot only. */
  colour: string;
}

/**
 * The menu where students choose their courses. Adding a course asks which year they are in.
 * `required` (first run) means at least one course must be added before it can be closed.
 */
export default function CoursesModal({
  options,
  courses,
  required,
  onChange,
  onClose,
}: {
  options: CourseOption[];
  courses: Course[];
  required: boolean;
  onChange: (next: Course[]) => void;
  onClose: () => void;
}) {
  /** The row currently asking "which year?", and whether it is a new course or a change. */
  const [asking, setAsking] = useState<{ id: Subject; mode: "add" | "change" } | null>(null);
  const [message, setMessage] = useState("");
  // Fixed for as long as the menu is open, so the title does not change under the student after the first course is added.
  const [firstRun] = useState(required);
  const doneRef = useRef<HTMLButtonElement | null>(null);
  const canClose = courses.length > 0;
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const canCloseRef = useRef(canClose);
  canCloseRef.current = canClose;

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (canCloseRef.current) closeRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      before?.focus();
    };
  }, []);

  const byId = (id: Subject) => courses.find((c) => c.subject === id);
  const name = (id: Subject) => options.find((o) => o.id === id)?.name ?? id;

  const choose = (id: Subject, year: CourseYear) => {
    if (asking?.mode === "change") {
      onChange(courses.map((c) => (c.subject === id ? { ...c, year } : c)));
      setMessage(`${name(id)} is now ${yearLabel(year)}.`);
    } else {
      onChange([...courses, { subject: id, year }]);
      setMessage(`${name(id)} added for ${yearLabel(year)}.`);
    }
    setAsking(null);
  };
  const remove = (id: Subject) => {
    if (courses.length <= 1) return;
    onChange(courses.filter((c) => c.subject !== id));
    setMessage(`${name(id)} removed. Your saved papers stay in History.`);
  };

  const btn =
    "min-h-10 cursor-pointer rounded-lg border-2 px-3.5 py-1.5 text-sm font-semibold transition";
  const link = "min-h-10 cursor-pointer px-2 text-sm font-semibold underline-offset-4 hover:underline";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4 pb-[max(1rem,calc(var(--sab)/var(--zoom)))] pt-[max(1rem,calc(var(--sat)/var(--zoom)))] print:hidden"
      onClick={(e) => e.target === e.currentTarget && canClose && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="courses-title"
        className="flex max-h-[calc((100dvh-var(--sat)-var(--sab)-32px)/var(--zoom))] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[color:var(--m-border)] bg-[color:var(--m-canvas)] m-dialog-shadow"
      >
        <div className="shrink-0 border-b border-[color:var(--m-divider)] px-5 py-4">
          {firstRun && <p className="mb-1 text-xs font-semibold text-[color:var(--m-accent-text)]">Step 2 of 2</p>}
          <div className="float-right"><More /></div>
          <h2 id="courses-title" className="text-lg font-bold text-[color:var(--m-heading)]">
            {firstRun ? "Choose your courses" : "Your courses"}
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-[color:var(--m-muted)]">
            Add the A-Levels you study. Papers, games and progress only show these, and each one remembers which year you are in.
          </p>
        </div>

        <ul className="divide-y divide-[color:var(--m-border)] overflow-y-auto px-5">
          {options.map((o) => {
            const course = byId(o.id);
            const isAsking = asking?.id === o.id;
            return (
              <li key={o.id} className="py-3">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: o.colour }} />
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-[color:var(--m-heading)]">{o.name}</div>
                    <div className="text-xs text-[color:var(--m-muted)]">
                      {o.code}
                      {course ? <span className="font-medium text-[color:var(--m-text)]"> · {yearLabel(course.year)}</span> : null}
                    </div>
                  </div>
                  {!isAsking &&
                    (course ? (
                      <div className="flex shrink-0 items-center">
                        <button
                          type="button"
                          onClick={() => setAsking({ id: o.id, mode: "change" })}
                          aria-label={`Change year for ${o.name}`}
                          className={`${link} text-[color:var(--m-accent-text)]`}
                        >
                          Change year
                        </button>
                        <button
                          type="button"
                          onClick={() => remove(o.id)}
                          disabled={courses.length <= 1}
                          aria-label={`Remove ${o.name}`}
                          title={courses.length <= 1 ? "You need at least one course" : undefined}
                          className={`${link} text-[color:var(--m-muted)] disabled:cursor-not-allowed disabled:no-underline disabled:opacity-50`}
                        >
                          Remove
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setAsking({ id: o.id, mode: "add" })}
                        aria-label={`Add ${o.name}`}
                        className={`${btn} shrink-0 border-[color:var(--m-field)] text-[color:var(--m-text)] hover:border-primary-light`}
                      >
                        Add
                      </button>
                    ))}
                </div>

                {isAsking && (
                  <div role="group" aria-label={`Which year are you in for ${o.name}?`} className="mt-3 border-l-4 border-primary pl-3">
                    <p className="text-sm font-semibold text-[color:var(--m-heading)]">Which year are you in?</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {([12, 13] as CourseYear[]).map((y) => (
                        <button
                          key={y}
                          type="button"
                          autoFocus={y === (course?.year ?? 13)}
                          aria-pressed={course?.year === y}
                          onClick={() => choose(o.id, y)}
                          className={`${btn} ${
                            course?.year === y
                              ? "border-primary bg-primary text-white"
                              : "border-[color:var(--m-field)] text-[color:var(--m-text)] hover:border-primary-light"
                          }`}
                        >
                          {yearLabel(y)}
                        </button>
                      ))}
                      <button type="button" onClick={() => setAsking(null)} className={`${link} text-[color:var(--m-muted)]`}>
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>

        <p role="status" aria-live="polite" className={message ? "px-5 pt-2 text-sm text-[color:var(--m-text)]" : "sr-only"}>
          {message}
        </p>

        <div className="flex shrink-0 items-center justify-between gap-3 border-t border-[color:var(--m-divider)] px-5 py-3.5">
          <p className="text-xs text-[color:var(--m-muted)]">
            {canClose ? `${courses.length} ${courses.length === 1 ? "course" : "courses"} added` : "Add at least one course to continue"}
          </p>
          <button
            ref={doneRef}
            type="button"
            onClick={onClose}
            disabled={!canClose}
            className="btn-chunk disabled:cursor-not-allowed disabled:opacity-50"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
