/** The games list is data (content/games.json). Adding a game = a record there + a component + one line in components/games/GameHost.tsx. */
import gamesJson from "@/content/games.json";
import type { Subject } from "@/types/mobic";

export type ContentGameId = "daily" | "match" | "gravity" | "hangman" | "markscheme" | "order";

export interface GameInfo {
  id: string;
  title: string;
  blurb: string;
  minutes: string;
  mode: string;
  /** Heading it is listed under on the Games page. */
  group: string;
  /** "builtin" games are the larger standalone components; "content" games share the GameShell and the content files. */
  kind: "builtin" | "content";
  /** "all" or the subject ids it has content for. */
  subjects: "all" | Subject[];
  /** "soon" games are listed but not playable. */
  status: "available" | "soon";
}

export const GAMES = gamesJson as unknown as GameInfo[];
export const gameSupports = (g: GameInfo, subject: Subject) => g.subjects === "all" || g.subjects.includes(subject);
export const isContentGame = (id: string): id is ContentGameId => GAMES.some((g) => g.id === id && g.kind === "content");
export const GAME_GROUPS = Array.from(new Set(GAMES.map((g) => g.group)));
