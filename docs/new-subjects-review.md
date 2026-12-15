# New subjects: what a teacher must check before students use them

Added: **Physics (AQA 7408)**, **Further Maths (Edexcel 9FM0)**, **Computer Science (OCR H446)**, **Economics A (Edexcel 9EC0)**.

All content below was drafted from the published specifications, not copied from past papers or official mark schemes, and is
marked `DRAFT, REVIEW BEFORE RELEASE` in its source file. Every numerical answer was recomputed by script and every code
answer was executed, but a subject teacher must still confirm the content is correct, on-spec and fairly marked.

| Item | File | Size | Review needed |
|---|---|---|---|
| Exam questions + mark schemes | `data/physicsbank.ts` | 24 | Worked answers, significant figures, mark split, AS vs A-Level year tag |
| | `data/furthermathsbank.ts` | 24 | Year tag (AS FM vs full), option each question belongs to, M/A/B marks |
| | `data/computersciencebank.ts` | 24 | OCR wording, mark points, year tag |
| | `data/economicsbank.ts` | 24 | AO split, levels-of-response descriptors for 8 and 12 mark answers |
| Blitz multiple-choice | `data/blitzextra.ts` | 30 each | One unambiguous correct answer per question |
| Flashcard starter decks | `components/FlashcardsGame.tsx` (`makeSeed`) | 1 deck x 3 cards each | Accuracy of the card backs |
| Chess fallback questions | `components/ChessRevisionGame.tsx` | 4 each | Only used if the Blitz bank is unavailable |
| Starter prompts | `app/page.tsx` (`MORE_PROMPTS`) | 15 each | Suitable, in-spec suggestions |
| AI guard rails (off-spec lists, firewalls) | `app/api/chat/route.ts` | 1 per subject | Is each "never teach" list right for the spec? |

## Known gaps and placeholders

- **Grade boundaries are estimates.** The four new subjects use placeholder percentages in `BOUNDARIES` (`app/page.tsx`).
  Replace with the official boundaries before relying on the predicted grade.
- **No Physics required practicals yet.** AQA 7408 has 12 required practicals; the exact titles could not be verified in this
  session, and the Practicals screen still lists Biology and Chemistry only. Add them from AQA's practical handbook. Do not invent
  video links.
- **Question banks are small** (24 per subject vs 100-180 for the original three). Generating a paper of 20 uses most of the bank.
- **Blitz backgrounds are reused**: Physics uses the Chemistry scene and the other three reuse the Mathematics scene.
  The lobby icons are new.
- **Computer Science** is built on OCR H446 (not Edexcel, which has no UK A-Level CS).
- Economics diagrams cannot be drawn; answers describe them in words.

## Bug fixed along the way

The chat API picked a subject using only the first three letters of its id, so every `aqa-*` subject (including Chemistry)
resolved to **Biology**. It now matches the exact id first. This affected the existing Chemistry tutor, not just the new subjects.
