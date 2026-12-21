"use client";
import PhoneGuide from "./PhoneGuide";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Subject } from "@/types/mobic";
import type { CourseSummary } from "./useSummaries";

export interface HomeCourse {
  id: Subject;
  name: string;
  code: string;
  colour: string;
  yearLabel: string;
  papers: { n: number; avg: number; grade: string };
}

export function Ring({ pct, colour, size = 76, stroke = 9, label, ink }: { pct: number; colour: string; size?: number; stroke?: number; label?: ReactNode; ink?: string }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <span className="relative inline-grid shrink-0 place-items-center" style={{ width: size, height: size }} aria-hidden>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={ink ? ink : "var(--m-track)"} strokeOpacity={ink ? 0.25 : 1} strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={ink ?? colour} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - Math.max(0, Math.min(100, pct)) / 100)} />
      </svg>
      <span className="absolute text-sm font-bold tabular-nums" style={{ color: ink ?? "var(--m-heading)" }}>{label ?? `${Math.round(pct)}%`}</span>
    </span>
  );
}

const H1 = ["text-2xl sm:text-3xl", "text-2xl sm:text-3xl", "text-xl sm:text-2xl md:text-2xl"];

/** "Good afternoon, Sam" on one line. If it would not fit it becomes "Hi, Sam", then smaller, so the name is never cut off. */
function Greeting({ greeting, name }: { greeting: string; name: string }) {
  const full = `${greeting}${name ? `, ${name}` : ""}`;
  const text = (l: number) => (l === 0 ? full : `Hi, ${name}`);
  const box = useRef<HTMLDivElement>(null);
  const probe = useRef<HTMLSpanElement>(null);
  const [level, setLevel] = useState(0);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      if (el.clientWidth !== width) {
        setWidth(el.clientWidth);
        setLevel(0);
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [width]);
  useEffect(() => setLevel(0), [full]);
  useEffect(() => {
    if (!name || !box.current) return;
    if (level < 2 && (probe.current?.offsetWidth ?? 0) > box.current.clientWidth) setLevel(level + 1);
  }, [level, width, name, full]);
  const cls = `${H1[level]} font-semibold leading-tight text-[color:var(--m-heading)]`;
  return (
    <div ref={box} className="relative min-w-0 flex-1 overflow-hidden">
      <h1 className={`${cls} min-w-0 md:overflow-hidden md:text-ellipsis md:whitespace-nowrap`} aria-label={full}>
        {text(level)}
      </h1>
      <span ref={probe} aria-hidden className={`${cls} pointer-events-none invisible absolute left-0 top-0 whitespace-nowrap`}>{text(level)}</span>
    </div>
  );
}

/** A flame and the day count. It turns orange when a streak is active. */
export function Streak({ n, size = 28 }: { n: number; size?: number }) {
  const on = n > 0;
  return (
    <p className="flex shrink-0 items-center gap-1.5" aria-label={on ? `${n} day streak` : "No streak yet"} title={on ? `${n} day streak` : "Practise today to start a streak"}>
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden style={{ color: on ? "#F97316" : "var(--m-faint)" }}>
        <path fill="currentColor" d="M12.5 2.5c.4 3-1.2 4.5-2.7 6.2C8.4 10.3 7.5 11.8 7.5 13.8c0 2.7 2.1 5 4.8 5s4.9-2.1 4.9-5c0-2.2-1.1-3.6-2.1-4.9-.3 1-.9 1.6-1.7 1.9.6-2.6.1-5.7-.9-8.3z" />
        {on && <path fill="#FDE68A" d="M12.2 18.8c-1.6 0-2.8-1.2-2.8-2.8 0-1.4.9-2.2 1.7-3 .4 1 1 1.5 1.7 1.7 0-.6.2-1.2.5-1.7.8.8 1.7 1.7 1.7 3 0 1.6-1.2 2.8-2.8 2.8z" />}
      </svg>
      <span className={`${size < 26 ? "text-base" : "text-lg"} font-medium tabular-nums leading-none text-[color:var(--m-heading)]`}>{n}</span>
    </p>
  );
}

const DAYS = ["S", "M", "T", "W", "T", "F", "S"];

export function WeekStrip({ week }: { week: number[] }) {
  const max = Math.max(1, ...week);
  const today = new Date().getDay();
  const total = week.reduce((a, b) => a + b, 0);
  return (
    <div role="img" aria-label={`${total} ${total === 1 ? "result" : "results"} in the last 7 days`} className="flex items-end gap-1.5">
      {week.map((n, i) => (
        <span key={i} className="flex flex-col items-center gap-1">
          <span
            className="block w-3.5 rounded-full"
            style={{ height: 6 + (n / max) * 26, background: n ? "var(--m-heading)" : "var(--m-track)" }}
          />
          <span className="text-[10px] font-semibold text-[color:var(--m-muted)]">{DAYS[(today - 6 + i + 14) % 7]}</span>
        </span>
      ))}
    </div>
  );
}

export default function StyledHome({
  subject, name, greeting, courses, summaries, week, streak, papersDone, focus, lastChat, onAsk, onOpenChat, onOpenTopic, onPractise, onManageCourses, onGo, askSlot,
}: {
  subject: Subject;
  name: string;
  greeting: string;
  courses: HomeCourse[];
  summaries: CourseSummary[];
  week: number[];
  streak: number;
  papersDone: number;
  focus: { id: string; name: string; why: string } | null;
  lastChat: { title: string } | null;
  onAsk: () => void;
  onOpenChat: () => void;
  /** Open a topic. Say which course it belongs to when it is not the active one: topic ids repeat across subjects. */
  onOpenTopic: (id: string, subject?: Subject) => void;
  onPractise: (s: Subject) => void;
  onManageCourses: () => void;
  onGo: (v: "exam" | "games" | "notes" | "practice" | "progress" | "flashcards") => void;
  askSlot?: ReactNode;
}) {
  const weeklyTotal = week.reduce((total, n) => total + n, 0);
  const first = focus ? { eyebrow: "Today", title: focus.name, body: focus.why, cta: "See steps", run: () => onOpenTopic(focus.id) } : lastChat ? { eyebrow: "Pick up where you left off", title: lastChat.title, body: "", cta: "Continue", run: onOpenChat } : null;
  const lead = courses.find((course) => course.id === subject);
  const quick: { v: "exam" | "games" | "notes" | "practice" | "progress" | "flashcards"; label: string }[] = [
    { v: "exam", label: "Papers" }, { v: "notes", label: "Notes" }, { v: "flashcards", label: "Flashcards" }, { v: "games", label: "Games" },
  ];

  return (
    <div className="m-dashboard grid min-w-0 grid-cols-1 items-start gap-6 lg:pt-2">
      {/* The streak sits beside the greeting; on a phone it lives in the top bar instead. */}
      <header className="flex items-center justify-between gap-4">
        <Greeting greeting={greeting} name={name} />
        <div className="hidden sm:block"><Streak n={streak} size={22} /></div>
      </header>

      {/* One thing to do now */}
      {first ? (
        <section aria-labelledby="today-h" className="min-w-0 border-b border-[color:var(--m-divider)] pb-5">
          <p id="today-h" className="flex items-center gap-2 text-sm font-medium text-[color:var(--m-muted)]">
            {lead && focus && <span aria-hidden className="size-2.5 rounded-full" style={{ background: lead.colour }} />}
            {first.eyebrow}{lead && focus ? ` · ${lead.name}` : ""}
          </p>
          <p className="mt-2 max-w-2xl [overflow-wrap:anywhere] text-xl font-semibold leading-snug text-[color:var(--m-heading)] sm:text-xl">{first.title}</p>
          {first.body && <p className="mt-1 max-w-xl text-sm text-[color:var(--m-text)]">{first.body}</p>}
          <div className="mt-4 flex flex-wrap gap-2.5">
            <button onClick={first.run} className="btn-chunk !px-4 !py-2 !text-sm">{first.cta}</button>
            {focus && (
              <button
                onClick={() => lead && onPractise(lead.id)}
                className="inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-[color:var(--m-text)] hover:bg-[color:var(--m-surface)]"
              >
                Practise this subject
              </button>
            )}
          </div>
        </section>
      ) : (
        <button onClick={onAsk} aria-label="Ask a question" className="group flex w-full items-center justify-between gap-4 rounded-xl border border-[color:var(--m-divider)] bg-[color:var(--m-surface)] px-4 py-3.5 text-left transition-colors hover:border-[color:var(--m-field)]">
          <span>
            <span className="block text-base font-medium text-[color:var(--m-heading)]">Ask a question</span>
            <span className="mt-1 block text-sm text-[color:var(--m-muted)]">Explore a topic or get feedback on your answer.</span>
          </span>
          <span className="shrink-0 text-[color:var(--m-accent-text)] motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5">
            <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14m-7-7 7 7-7 7" /></svg>
          </span>
        </button>
      )}

      <div className="m-home-side min-w-0 space-y-6 [@media(hover:hover)]:[&_li_button:not(:hover):not(:focus-visible)_svg]:invisible">
        {weeklyTotal > 0 && (
          <section className="flex flex-wrap items-center justify-between gap-3 border-b border-[color:var(--m-divider)] pb-5">
            <div>
              <h2 className="m-section-title">Last 7 days</h2>
              <p className="mt-1 text-sm text-[color:var(--m-muted)]">{weeklyTotal} {weeklyTotal === 1 ? "result" : "results"} across your courses</p>
            </div>
            <WeekStrip week={week} />
          </section>
        )}
        {askSlot}
      </div>

      <section aria-labelledby="subj-h" className="m-subjects min-w-0">
        <div className="mb-1 flex items-baseline justify-between gap-3">
          <h2 id="subj-h" className="m-section-title">Your subjects</h2>
          <button onClick={onManageCourses} className="min-h-10 text-sm font-medium text-[color:var(--m-muted)] underline-offset-4 hover:underline">Add or change</button>
        </div>
        <ul className="divide-y divide-[color:var(--m-divider)]">
          {courses.map((c) => {
            const s = summaries.find((x) => x.subject === c.id);
            const coverage = Math.round((s?.coverage ?? 0) * 100);
            const big = s?.grade ? s.grade.replace(" to ", "–") : c.papers.n ? c.papers.grade : null;
            const go = () => (s?.next ? onOpenTopic(s.next.id, c.id) : onPractise(c.id));
            return (
              <li key={c.id}>
                <button onClick={go} className="m-subject-row group grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 rounded-lg px-1 py-3.5 text-left transition-colors hover:bg-[color:var(--m-surface)] sm:px-2">
                  <span aria-hidden className="size-2 rounded-full" style={{ background: c.colour }} />
                  <span className="min-w-0">
                    <span className="block text-[15px] font-medium leading-tight text-[color:var(--m-heading)]">{c.name}</span>
                    <span className="mt-1 block text-xs text-[color:var(--m-muted)]">{c.code} · {c.yearLabel} · {coverage}% covered</span>
                  </span>
                  <span className="text-right">{big && <>
                    <span className="block text-xl font-semibold leading-none tabular-nums text-[color:var(--m-heading)]">{big}</span>
                    <span className="mt-1 block text-[11px] text-[color:var(--m-muted)]">{s?.target ? `target ${s.target}` : s?.grade ? "estimate" : "from papers"}</span></>}
                  </span>
                  <span className="m-subject-next col-start-2 col-end-4 min-w-0 text-[13px] font-normal text-[color:var(--m-muted)] group-hover:text-[color:var(--m-accent-text)]">{s?.next ? `Next: ${s.next.name}` : `Practise ${c.name}`}</span>
                  <span aria-hidden className="m-subject-arrow hidden text-[color:var(--m-muted)] [@media(hover:hover)]:invisible group-hover:!visible group-focus-visible:!visible">→</span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-label="More to do" className="md:hidden">
        <ul className="flex flex-wrap gap-x-6">
          {quick.map((q) => (
            <li key={q.v}>
              <button onClick={() => onGo(q.v)} className="min-h-12 text-sm font-medium text-[color:var(--m-accent-text)] underline-offset-4 hover:underline">{q.label}</button>
            </li>
          ))}
        </ul>
      </section>
      <footer className="col-span-full order-last flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-[color:var(--m-divider)] py-3 text-xs text-[color:var(--m-muted)] [&>button]:font-medium [&>button]:text-[color:var(--m-muted)] [&>button>svg:last-child]:hidden">
        <PhoneGuide />
        <p>© {new Date().getFullYear()} Mobic AI · Founded by Omar Hawamda</p>
      </footer>
    </div>
  );
}
