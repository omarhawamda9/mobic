"use client";

import { useEffect, useState } from "react";
import { GAMES, GAME_GROUPS, gameSupports, type GameInfo } from "@/lib/games";
import { dailyStreak, getBest, getDaily } from "@/lib/gameStats";
import { getSubject } from "@/lib/subjects";
import type { Subject } from "@/types/mobic";

/** One column on a phone, two on a wide screen, three on a very wide one when the games divide evenly. */
const columns = (n: number) => (n > 1 ? `xl:grid xl:grid-cols-2 xl:gap-x-12 ${n % 3 === 0 ? "min-[1700px]:grid-cols-3" : ""}` : "");

/** One short line of progress for a game, from the scores saved on this device. */
function statFor(g: GameInfo, subject: Subject, _tick: number): string {
  if (typeof window === "undefined" || _tick === 0) return "";
  if (g.id === "daily") {
    const d = getDaily(subject);
    const streak = dailyStreak();
    return `${d ? `Done today: ${d.score}/5` : "Not played yet today"}${streak > 0 ? ` · ${streak} day streak` : ""}`;
  }
  const b = getBest(g.id, subject);
  if (b === null) return "";
  if (g.id === "match") return `Best ${b.toFixed(1)}s`;
  if (g.id === "gravity") return `Best ${b} points`;
  if (g.id === "hangman") return `Best ${b} terms`;
  if (g.id === "markscheme" || g.id === "order") return `Best ${b}%`;
  return "";
}

/**
 * Games landing page for the course chosen in the top bar. The Daily Challenge is the one primary action;
 * every other game has a secondary "Play" so the page has a single focal point.
 * Which games exist, and for which subjects, comes from content/games.json.
 */
export default function GamesHub({
  subject,
  onPlay,
}: {
  subject: Subject;
  onPlay: (gameId: string, subject: Subject) => void;
}) {
  const info = getSubject(subject);
  const [tick, setTick] = useState(0);
  useEffect(() => setTick((n) => n + 1), [subject]); // read saved scores on the client, after hydration
  const rule = "border-[color:var(--m-border)]";
  return (
    <div className="m-page space-y-8">
      <header>
        <h1 className="text-3xl font-bold leading-tight text-[color:var(--m-heading)]">Games</h1>
        <p className="mt-1 text-[15px] text-[color:var(--m-muted)]">Revise by playing. Every game uses questions from {info.name}.</p>
      </header>

      {GAME_GROUPS.map((group, gi) => (
        <section key={group} aria-labelledby={`games-h-${gi}`}>
          <h2 id={`games-h-${gi}`} className="mb-1 text-xl font-bold text-[color:var(--m-heading)]">
            {group}
          </h2>
          <ul className={`${group === GAME_GROUPS[0] ? "" : "border-t"} ${columns(GAMES.filter((g) => g.group === group).length)} ${rule}`}>
            {GAMES.filter((g) => g.group === group).map((g) => {
              const supported = gameSupports(g, subject);
              const playable = g.status === "available" && supported;
              const stat = statFor(g, subject, tick);
              return (
                <li
                  key={g.id}
                  className={g.id === "daily" ? "flex flex-wrap items-center gap-x-6 gap-y-3 rounded-3xl px-5 py-5 sm:px-6" : `flex flex-wrap items-center gap-x-6 gap-y-3 border-b py-5 ${rule}`}
                  style={g.id === "daily" ? { background: `color-mix(in srgb, ${info.colour} 13%, var(--m-canvas))` } : undefined}
                >
                  <div className="min-w-0 flex-1 basis-64">
                    <h3 className="text-lg font-semibold text-[color:var(--m-heading)]">{g.title}</h3>
                    <p className="mt-0.5 text-[15px] leading-relaxed text-[color:var(--m-text)]">{g.blurb}</p>
                    <p className="mt-1 text-xs text-[color:var(--m-muted)]">
                      {g.minutes} · {g.mode}
                      {stat ? <> · <span className="font-semibold text-[color:var(--m-text)]">{stat}</span></> : null}
                    </p>
                  </div>
                  {playable ? (
                    <button onClick={() => onPlay(g.id, subject)} className={g.id === "daily" ? "btn-chunk shrink-0" : "inline-flex min-h-11 shrink-0 items-center rounded-full bg-[color:var(--m-track)] px-5 text-[15px] font-semibold text-[color:var(--m-heading)] transition hover:brightness-95"} aria-label={`${g.id === "daily" && getDaily(subject) ? "View" : "Play"} ${g.title} with ${info.name}`}>
                      {g.id === "daily" && getDaily(subject) ? "View" : "Play"}
                    </button>
                  ) : (
                    <p className="shrink-0 text-sm text-[color:var(--m-muted)]">{g.status === "soon" ? "Coming soon" : `Not available for ${info.name} yet`}</p>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
