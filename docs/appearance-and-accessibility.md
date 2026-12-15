# Themes and accessibility settings

Students open **Settings** (gear icon) to change how the app looks and behaves. Everything applies immediately, is remembered
on that device only (browser storage key `mobic.appearance.v1`), and nothing is sent to a server.

## What is offered

| Setting | Options | Notes |
|---|---|---|
| Theme | Auto, Light, Dark, High contrast, Warm | Auto follows the device (dark mode, and "more contrast" if the device asks for it) and updates live. New students start on Auto; existing students keep their saved light/dark choice. |
| Colour theme | Indigo, Teal, Rose, Violet, Amber, Graphite | Accent for buttons, highlights and links. High contrast uses its own fixed colours. |
| Colour-blind-safe colours | On / off | Works with every theme. Replaces red/green cues (examiner ticks, scores, correct/wrong, progress) with blue/orange (Okabe-Ito based) and recolours grade pills. A letter or word is always shown as well. |
| Text size | Standard, Large, Larger, Largest | 100 / 115 / 130 / 150%. Applies to the whole app and the games. Limited on small screens so nothing is cut off (see below). |
| Reading font | Standard, Atkinson Hyperlegible, Lexend | Both fonts are open source (SIL OFL) and are only downloaded if chosen. |
| Roomier spacing | On / off | Looser line, letter and word spacing. |
| Animation | Match device, Reduce, Full | Reduce stops transitions and flips, and freezes the Blitz scenery. |
| Read aloud | Voice, speed (0.7x to 1.3x) | A **Listen** button on every tutor reply and every exam question (it reads the question, plus the model answer and mark scheme when they are shown). Uses the browser's built-in voice; no audio or text leaves the device. |
| Extra time | None, +25%, +50% | Adds time to the paper timer and to the "Time allowed" box. |

## How it works (for developers)

- `lib/appearance.ts` holds every theme, accent and semantic colour (good / bad / warning / examiner mark) as CSS variables,
  and the load/save/apply logic. **The values are generated and were contrast-checked by script** (text 4.5:1, high contrast 7:1,
  field borders and focus rings 3:1). If you change a colour, re-check it; do not eyeball it.
- The app root sets those variables inline and mirrors the choices onto `<html>` as `data-theme`, `data-cb`, `data-font`,
  `data-spacing` and `data-motion`, so plain CSS (`app/globals.css`) and the games can react.
- A tiny script in `app/layout.tsx` (`BOOT_SCRIPT`) sets the saved theme before first paint, so there is no flash.
- Flashcards, Chess and Practicals read their colours from the same variables, so they follow the theme. **Blitz keeps its pixel-art
  night scenery on purpose** (it follows Animation, Reading font and Text size, and its text is checked for contrast in every theme).
- Text size uses CSS `zoom` on the app root, which also scales the inline pixel sizes used in the games. Because zoom narrows the
  usable width, it is capped so the layout never drops below the narrowest width of its breakpoint tier
  (phones: 320px; tablets: 640/768px). On a 390px phone the largest size therefore gives about 122%.
- `lib/speech.ts` converts Markdown and LaTeX to speakable text and reads it in sentence-sized chunks (some browsers cut off a single
  long utterance).
- `components/PaperTimer.tsx` is clock-based (stays correct if the tab sleeps) and announces half-way, 10, 5 and 1 minute left, and
  time up, to screen readers without chattering every second.

## Known limits

- Blitz scenery is always dark, and its right/wrong flashes still use red/green with text labels.
- The exam sheet (the paper itself) is always black on white, like a printed paper.
- Read-aloud quality depends on the voices installed on the student's device. Maths is converted to words by simple rules
  (fractions, powers, roots, sums, integrals, Greek letters); unusual notation may be read oddly.
- Cosmetic colour themes change accents only, not backgrounds.
- Text-size on tablets is limited more than on phones (a layout constraint); the browser's own zoom still works everywhere.

## Verification (89 automated scans, plus functional checks)

axe-core (WCAG 2.0/2.1/2.2 A and AA) was run on 12 screens in each of the four themes, six accent colours in light and dark, colour-blind-safe
mode in every theme, text size 150% with roomier spacing, and both reading fonts.

- **Passed:** no contrast, name, role or structure violations on the dashboard, chat reply, exam builder, timed paper, Settings, history,
  Flashcards, Chess, Practicals or Blitz in any theme.
- **Fixed during the scan:** the subject tag on the Flashcards study screen used a mint green that was 1.77:1 on light and warm backgrounds;
  it is now theme-coloured text with a coloured dot. The chess board squares no longer flag (coordinates are drawn as generated content).
- **Still flagged (1 item):** the Flashcards flip control. Its accessible name is the card face currently showing ("Question: ...",
  then "Answer: ..."), which is what a screen-reader user needs, but axe's WCAG 2.5.3 rule wants the name to contain *all* visible text,
  which would include the hidden face. Left as is on purpose.
- **Functional checks passed:** read-aloud reads a tutor reply (mark scheme included, LaTeX converted to words) and an exam question;
  the timer counts down and shows "+25% extra time" in both the timer and the paper header; text zoom never overflows the page at
  320 to 1440px wide.
- **Not verified:** real screen readers (VoiceOver, NVDA), real device voices for read-aloud, and Blitz's colour-blind mode (its
  right/wrong flashes keep red/green with text labels).
