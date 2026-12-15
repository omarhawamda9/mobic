# Progress, topics and revision notes

## The idea
Every scored thing a student does is a small **result** against a **topic**. From those results the Progress page works out strengths, suggests next steps, and links to the revision notes for that topic. Notes are the "fix it" step of: measure, diagnose, recommend, revise, re-measure.

## The topic map
`content/topics/<subject>.json` lists every topic at the specification's own numbered level, taken from the exam boards' published specifications:

| Course | Topics | Numbering |
|---|---:|---|
| AQA Biology 7402 | 39 | 3.1.1 to 3.8.4 |
| AQA Chemistry 7405 | 34 | 3.1.1 to 3.3.16 |
| AQA Physics 7408 | 18 | 3.1.1 to 3.8.1 (AQA's broad sections such as 3.4.1 Force, energy and momentum are single topics) |
| OCR Computer Science H446 | 24 | 1.1.1 to 2.3.1 |
| Edexcel Economics A 9EC0 | 87 | 1.1.1 to 4.5.4 |
| Edexcel Mathematics 9MA0 | 89 | Pure 1.1 to 10.5, Stats 1.1 to 5.3, Mech 6.1 to 9.1 (Edexcel numbers content areas and points, not x.x.x) |
| Edexcel Further Maths 9FM0 | 104 | Core 1.1 to 9.9, then each optional paper's topics (FP1, FP2, Stats1, Stats2, Mech1, Mech2, Dec1, Dec2) |

Each topic has an id, a code, a name, a unit (its group, shown as a heading), the first year it is taught, and keywords. Questions, key terms, processes, notes, Blitz questions and tutor tags all resolve to these ids (`lib/topics.ts`). Exam questions, key terms and processes are tagged explicitly. Blitz, Chess and tutor-marked answers are placed by the specification number the source gives, or by matching keywords within the right unit; when they cannot be placed they still count for the course but not for a topic.

`npm run coverage` writes `docs/topic-coverage.md`: how many questions, terms, processes and notes each topic has. Topics with zeros are what to write next. Many fine topics have no questions yet, so a topic page falls back to its unit's content for games and practice and says so.

The titles for Edexcel Maths and Further Maths topics were shortened by us from the specification's point wording. Check numbering against the specification before relying on it.

## Where results come from
| Source | Result recorded | Weight |
|---|---|---|
| Exam papers (when the score is saved) | each marked question: marks got out of marks available | 1.0 |
| Tutor-marked answers | the score and spec tag the tutor returns | 1.0 |
| Mark Scheme Match | points found out of points available | 1.0 |
| Order the Steps | steps in the right place | 0.7 |
| Daily Challenge, Blitz, Chess | right or wrong per question | 0.6 |
| Match, Gravity, Hangman | right or wrong per term | 0.4 |

Stored on this device only (`mobic.evidence.v1`, newest 6,000). Saving the same paper again replaces its results.

## How strengths are worked out (`lib/strengths.ts`)
- Recent results count more (half-life 21 days) and exam-style work counts more than quick games.
- A topic needs **3 results** before it gets a label: Needs work (under 50%), Getting there (50 to 74%), Strong (75% and over). Fewer shows "Early days".
- "Due a refresh": getting there or strong, but not practised for 14 days.
- The student's own rating (Shaky, OK, Confident) is shown next to the results, with a gentle note where they disagree.
- **Early grade estimate**: only from exam-style work (papers, tutor marking, Mark Scheme Match), at least 12 results across 3 topics. Shown as a range from the course's grade boundaries, with a note when those boundaries are estimates.

## Next steps (`lib/nextSteps.ts`)
Chosen by state and by what content exists for the topic: read the notes, learn the terms (Match), recall them (Hangman), learn what earns marks (Mark Scheme Match), put processes in order, practise questions, ask the tutor. Games started from a topic use that topic's content when there is enough of it, and return to the topic page.

## Revision notes
One Markdown file per topic: `content/notes/<subject>/<topic id>.md`. All are blank for now, so every topic shows "Notes for this topic are on the way". When a file has text it is shown on the topic page (maths and chemistry supported). Add `<!-- reviewed: Name, date -->` on the first line once a teacher has checked it; without that the page says "Draft: not yet checked by a teacher". `npm run validate` checks every topic has a notes file and no file is orphaned.
