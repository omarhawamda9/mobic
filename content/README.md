# Content

Everything a teacher or editor might change lives here as plain JSON. No code edits needed for most changes.

| File | What it holds |
|---|---|
| `subjects.json` | One record per subject: names, spec code, colour, exam-paper titles, grade boundaries, how the games name it |
| `prompts.json` | The "Try asking" starter prompts, per subject |
| `questions/<subject>.json` | Exam questions with model answers and mark schemes, one file per subject. Loaded only when that subject's papers are opened |
| `glossary/<subject>.json` | Key terms and definitions (50 per subject) for Match, Gravity, Key Term Hangman and the Daily Challenge. A definition must not contain its own term |
| `sequences/<subject>.json` | Ordered steps of processes and methods for Order the Steps (6 per subject, 4 to 8 steps each) |
| `topics/<subject>.json` | The topic map at the specification's numbered level: id, code (e.g. `3.1.2`), name, unit, year, keywords. Questions, terms, processes, notes, progress and the games all point at these ids |
| `notes/<subject>/<topic id>.md` | Revision notes, one Markdown file per topic. An empty file shows "Notes coming soon". Put `<!-- reviewed: Name, date -->` on the first line once a teacher has checked it. Maths and chemistry can use `$...$` |
| `games.json` | The games list on the Games page: title, blurb, length, which subjects, available or coming soon |

## Check your changes

```
npm run validate
npm run coverage   # writes docs/topic-coverage.md: content per topic
```

It lists every problem (missing fields, duplicate ids, marks out of range, unmatched `$` in maths, boundaries that don't fall, unknown subjects). It also runs automatically before `npm run build`, so a broken file cannot ship.

## Review status (important)

- **Biology, Chemistry, Maths**: original banks.
- All glossary terms and step sequences are DRAFT too: have a teacher check them.
- **Physics (AQA 7408), Further Maths (Edexcel 9FM0), Computer Science (OCR H446), Economics (Edexcel 9EC0)**: DRAFT. Written from the published specifications, not copied from past papers. 24 questions each. A teacher must check every answer, mark scheme and AO split before release.
- Grade boundaries with `"boundariesProvisional": true` are estimates. Replace them with the published boundaries.

## Add a subject

1. Add a record to `subjects.json` (copy an existing one).
2. Add its starter prompts to `prompts.json` (8 or more).
3. Create `questions/<id>.json` (an empty list `[]` is allowed; the page says "being populated"), `glossary/<id>.json` (20+ terms) and `sequences/<id>.json` (3+ processes).
4. Add the id to the `Subject` type in `types/mobic.ts`, and a chat kind in `app/api/chat/route.ts`.
5. `npm run validate`.

Not yet data-driven (still in code): the Blitz question bank (`data/blitzbank.ts`, `data/blitzextra.ts`), the Chess and Flashcards subject lists, the Required Practicals bank, and the AI marking rules per subject in the chat route.

## Add a game

1. Add a record to `games.json`.
2. Build the component and give it an `initialSubject` prop.
3. Add its id to the views in `app/page.tsx` and render it like Blitz and Chess.
