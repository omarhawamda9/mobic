"use client";
import More from "@/components/site/More";

import { PixelSubjectBackdrop } from "./PixelSubjectBackdrop";
import { getSubject } from "@/lib/subjects";
import type { Subject } from "@/types/mobic";
import type { ContentGameId } from "@/lib/games";
import { GameArt, GameGlyph, gameStyle } from "./GameArt";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";

/** What the "leave" buttons say: "Back to Games", or "Back to topic" when a game was started from a topic page. */
export const BackLabelContext = createContext("Back to Games");
export const useBackLabel = () => useContext(BackLabelContext);

/** Secondary button used across the games. */
export const btn2 =
  "inline-flex min-h-11 items-center justify-center rounded-full bg-[color:var(--m-track)] px-4 text-sm font-semibold text-[color:var(--m-text)] transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-40";

/** Follows the in-app "Animation" setting and the device's reduce-motion preference. */
export function useReducedMotion() {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    const el = document.documentElement;
    const read = () => setReduce(el.dataset.motion === "reduce");
    read();
    const mo = new MutationObserver(read);
    mo.observe(el, { attributes: true, attributeFilter: ["data-motion"] });
    return () => mo.disconnect();
  }, []);
  return reduce;
}

/** Loads content for a game and reports loading and failure, so each game only handles the happy path. */
export function useContent<T>(load: () => Promise<T>, key: string) {
  const [data, setData] = useState<T | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    setData(null);
    setFailed(false);
    load().then((d) => live && setData(d)).catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return { data, failed };
}

/** Full-screen frame shared by the content games: back link, course, title, Escape to leave. */
export default function GameShell({
  title,
  subject,
  game,
  course,
  onClose,
  children,
}: {
  title: string;
  subject: Subject;
  game: ContentGameId;
  course: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const backLabel = useBackLabel();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.key === "Escape" && !(t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div role="region" aria-label={title} style={gameStyle(subject)} className="game-stage fixed inset-0 z-50 overflow-y-auto bg-[color:var(--m-canvas)] text-[color:var(--m-text)]">
      {game === "match" || game === "daily" ? (
        <PixelSubjectBackdrop subject={getSubject(subject).game.scene} isMenu={false} intensity={1} className="match-art" />
      ) : <GameArt subject={subject} />}
      <div data-game={game} className="m-game mx-auto max-w-3xl px-4 pb-[max(2.5rem,var(--sab))] pt-[max(1.25rem,var(--sat))]">
        <div className="flex items-center justify-between gap-3">
          <button onClick={onClose} className="-ml-2 min-h-11 shrink-0 px-2 text-sm font-medium text-[color:var(--m-muted)] hover:text-[color:var(--m-heading)]">
            &larr; {backLabel}
          </button>
          <span className="ml-auto truncate text-sm text-[color:var(--m-muted)]">{game === "match" || game === "daily" ? getSubject(subject).name : course}</span>
          <More />
        </div>
        <h1 ref={heading} tabIndex={-1} className="mt-3 flex items-center gap-3 m-title outline-none">
          <GameGlyph id={game} />
          {title}
        </h1>
        {children}
      </div>
    </div>
  );
}

export const Loading = ({ failed, what }: { failed: boolean; what: string }) =>
  failed ? (
    <p role="alert" className="mt-6 text-[15px] text-[color:var(--m-error-text)]">
      Couldn&apos;t load the {what}. Check your connection and go back to try again.
    </p>
  ) : (
    <p role="status" className="m-loading mt-6 text-[15px] text-[color:var(--m-muted)]">
      Loading {what}...
    </p>
  );

/** The end-of-game block: big result, best score, and what to do next. */
export function Result({ headline, detail, children }: { headline: string; detail?: string; children?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.focus();
  }, []);
  return (
    <div ref={ref} tabIndex={-1} className="game-result mt-6 rounded-lg bg-[color:var(--m-surface)] p-5 outline-none">
      <p className="text-2xl font-bold text-[color:var(--m-heading)]">{headline}</p>
      {detail && <p className="mt-1 text-[15px] text-[color:var(--m-muted)]">{detail}</p>}
      {children}
    </div>
  );
}

/** Decorative companion to the visible, spoken round or result count. */
export function RoundMeter({ count, filled, results }: { count: number; filled: number; results?: boolean[] }) {
  return (
    <div className="game-meter" aria-hidden>
      {Array.from({ length: count }, (_, k) => (
        <span key={k} data-state={results?.[k] !== undefined ? (results[k] ? "good" : "bad") : k < filled ? "active" : undefined} />
      ))}
    </div>
  );
}
