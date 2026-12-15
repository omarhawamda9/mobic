"use client";

import type { ComponentType } from "react";
import type { Subject } from "@/types/mobic";
import type { ContentGameId } from "@/lib/games";
import { getSubject } from "@/lib/subjects";
import { BackLabelContext } from "./GameShell";
import DailyGame from "./DailyGame";
import GravityGame from "./GravityGame";
import HangmanGame from "./HangmanGame";
import MarkSchemeGame from "./MarkSchemeGame";
import MatchGame from "./MatchGame";
import OrderGame from "./OrderGame";

export interface GameProps {
  subject: Subject;
  year: 12 | 13;
  /** e.g. "AQA A-Level Physics (7408)" */
  courseName: string;
  /** e.g. "Physics" */
  subjectName: string;
  onClose: () => void;
  onAskAI?: (prompt: string) => void;
  /** When set, the game uses this topic's content if there is enough of it. */
  topicId?: string;
}

/** One line per game: add a game's component here after adding it to content/games.json. */
const GAME_COMPONENTS: Record<ContentGameId, ComponentType<GameProps>> = {
  daily: DailyGame,
  match: MatchGame,
  gravity: GravityGame,
  hangman: HangmanGame,
  markscheme: MarkSchemeGame,
  order: OrderGame,
};

export default function GameHost({ id, subject, year, topicId, onClose, onAskAI }: { id: ContentGameId; subject: Subject; year: 12 | 13; topicId?: string; onClose: () => void; onAskAI?: (p: string) => void }) {
  const info = getSubject(subject);
  const Game = GAME_COMPONENTS[id];
  return (
    <BackLabelContext.Provider value={topicId ? "Back to topic" : "Back to Games"}>
      <Game subject={subject} year={year} courseName={info.fullName} subjectName={info.name} onClose={onClose} onAskAI={onAskAI} topicId={topicId} />
    </BackLabelContext.Provider>
  );
}
