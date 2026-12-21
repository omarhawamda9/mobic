"use client";

import { useEffect, useState } from "react";
import { GAMES, GAME_GROUPS, gameSupports, type GameInfo } from "@/lib/games";
import { dailyStreak, getBest, getDaily } from "@/lib/gameStats";
import { getSubject } from "@/lib/subjects";
import { Trophy } from "./games/Awards";
import { GameArt, GameGlyph, gameStyle } from "./games/GameArt";
import type { Subject } from "@/types/mobic";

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
    <div className="m-page m-games game-stage relative" style={gameStyle(subject)}>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="m-title">Games</h1>
          <p className="mt-1 text-[15px] text-[color:var(--m-muted)]">Revise by playing. Every game uses questions from {info.name}.</p>
        </div>
        <button onClick={() => onPlay("leaderboard", subject)}
          className="inline-flex min-h-14 items-center gap-3 rounded-xl border border-[color:var(--m-border)] bg-[color:var(--m-surface)] px-4 py-2 text-left text-[color:var(--m-heading)] transition-colors hover:border-[color:var(--game-tone)]">
          <Trophy />
          <span className="font-semibold">Blitz leaderboard<span className="block text-xs font-medium text-[color:var(--m-muted)]">{info.name}</span></span>
          <svg aria-hidden="true" className="text-[color:var(--m-muted)]" width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="2"><path d="m7 4 5 5-5 5"/></svg>
        </button>
      </header>

      {GAME_GROUPS.map((group, gi) => (
        <section key={group} aria-labelledby={`games-h-${gi}`}>
          <h2 id={`games-h-${gi}`} className="mb-2 m-section-title">
            {group}
          </h2>
          <ul className={`${group === GAME_GROUPS[0] ? "" : "border-t"} ${rule}`}>
            {GAMES.filter((g) => g.group === group).map((g) => {
              const supported = gameSupports(g, subject);
              const playable = g.status === "available" && supported;
              const stat = statFor(g, subject, tick);
              return (
                <li
                  key={g.id}
                  className={g.id === "daily" ? "game-stage relative flex flex-wrap items-center gap-x-4 gap-y-3 overflow-hidden rounded-2xl border border-[color:var(--m-border)] bg-[color:var(--m-surface)] px-4 py-4" : `flex flex-wrap items-center gap-x-4 gap-y-3 border-b py-3 ${rule}`}
                >
                  {g.id === "daily" && <GameArt subject={subject} />}
                  <div className="min-w-0 flex-1 basis-44">
                    <div className="flex items-center gap-2.5">
                      <GameGlyph id={g.id} />
                      <h3 className="text-base font-semibold text-[color:var(--m-heading)]">{g.title}</h3>
                    </div>
                    <p className="mt-1.5 text-sm leading-relaxed text-[color:var(--m-muted)]">{g.blurb}</p>
                    <p className="mt-1 text-xs text-[color:var(--m-muted)]">
                      {g.minutes} · {g.mode}
                      {stat ? <> · <span className="font-semibold text-[color:var(--m-text)]">{stat}</span></> : null}
                    </p>
                  </div>
                  {playable ? (
                    <button onClick={() => onPlay(g.id, subject)} className={g.id === "daily" ? "btn-chunk shrink-0" : "inline-flex min-h-11 shrink-0 items-center rounded-lg bg-[color:var(--m-track)] px-4 text-sm font-medium text-[color:var(--m-heading)] transition-colors hover:bg-primary/10"} aria-label={`${g.id === "daily" && getDaily(subject) ? "View" : "Play"} ${g.title} with ${info.name}`}>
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
