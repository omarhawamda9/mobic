# Games

The Games page (sidebar: Practise > Games) asks which course the student is revising (the open course is already chosen), then lists the games. The list is `content/games.json`.

| Game | Content it uses | What it practises |
|---|---|---|
| Daily Challenge | `glossary/<subject>.json` | Five questions, same for everyone on a course each day (seeded by date + subject). One go a day, streak, copy-to-share result |
| Speed Blitz | `data/blitzbank.ts`, `data/blitzextra.ts` | Quick-fire multiple choice against the clock |
| Match | glossary | Pair six terms with definitions; timed, +1 s per wrong pair, best time saved |
| Gravity | glossary | Definitions fall; type the term. 3 lives, 20 terms, pace setting, Pause, extra-time setting applied, forgiving spelling, missed terms listed at the end |
| Key Term Hangman | glossary | Guess the term from its definition, 8 terms, 6 lives, optional hint |
| Mark Scheme Match | `questions/<subject>.json` | Pick the statements that earn marks from an exam question; decoys come from other questions |
| Order the Steps | `sequences/<subject>.json` | Put a process or method in order with up/down buttons |
| Revision Chess | `data/blitzbank.ts` | Answer a question to earn each move |

Scores and the Daily history are stored on the device only (`mobic.games.v1`).

## Accessibility notes

- Nothing needs a mouse or drag: Order uses buttons, Hangman accepts the keyboard, Gravity is typed.
- Gravity is the only timed-pressure game, so it has Relaxed/Normal/Fast, Pause, and uses the Extra time setting. With reduced motion on, definitions move in one-second steps and show a countdown number.
- Results and feedback are announced through live regions; correct/wrong is never colour alone.

## Adding a game

1. Add a record to `content/games.json` (`kind: "content"`).
2. Write the component taking `GameProps` (see `components/games/GameHost.tsx`), wrap it in `GameShell`, add one line to `GAME_COMPONENTS`, and add its id to `ContentGameId` in `lib/games.ts`.
3. If it needs new content, add a folder under `content/`, a loader in `lib/gameContent.ts`, and a check in `scripts/validate-content.mjs`.

## Content status

All glossary terms and step sequences are DRAFT for review by a subject teacher. Definitions were written for this app from the specifications.
