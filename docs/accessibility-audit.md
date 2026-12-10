# Accessibility audit: WCAG 2.2 Level AA

Scope: the redesigned Mobic AI app on desktop (1440x900), light and dark themes, plus 390px and 320px
for reflow. Method: axe-core 4 (WCAG 2.0/2.1/2.2 A and AA plus best-practice tags) on 11 screens x 2 themes
and 5 in-game screens, plus scripted keyboard, focus, dialog, reflow, text-spacing, target-size and
reduced-motion checks in Chromium.

**Not done:** no screen reader (VoiceOver/NVDA/JAWS) testing, no real-device touch testing, and the
YouTube embeds on the Practicals screen were not loadable from the test environment, so video captions and
player controls are unverified. Automated tools cover roughly a third of WCAG; treat "pass" below as
"no failure found by these checks", not as a conformance claim.

## Result

| | Before fixes | After fixes |
|---|---|---|
| axe violations, main screens (22 screen/theme combos) | 8 rule types, 259 elements | **0** |
| axe violations, in-game screens | not scanned | 2 rule types, 9 elements (minor, see below) |

## Failures found, and fixed

| # | WCAG | Level | Finding | Fix |
|---|---|---|---|---|
| 1 | 1.4.3 Contrast (Min) | AA | 145 elements: white on bright Tailwind-500 buttons/tiles (2.1-3.7:1), white on pen-blue (3.8:1), dim chart/label text #64748B on navy (3.4:1) | Darker 600/700 shades (all >= 4.7:1), pen blue darkened to 5.4:1, dim text lifted to 5.8:1, "marking points" tag uses the theme's error-text colour |
| 2 | 2.4.7 / 1.4.11 | AA | My focus ring was yellow (#FFD84D) = **1.3:1** on light surfaces, effectively invisible | Theme-aware ring: 3px dark blue (8:1) on light, yellow (13:1) on dark and game screens; overrides inline `outline:none` |
| 3 | 2.4.3 / 2.1.2 | A | Dialogs had `aria-modal` but Tab could reach the page behind (and the game overlays sat over a tabbable sidebar) | Background (`aside`, `main`, tab bar) is `inert` while any dialog/game is open; focus returns to the trigger on close |
| 4 | 2.4.1 Bypass Blocks | A | No skip link; 15+ tab stops in the sidebar before content | "Skip to main content" link, first tab stop, moves focus into `<main>` |
| 5 | 2.5.3 Label in Name | A | `aria-label="Biology paper history"` did not contain the visible text (22 elements) | Removed the label so the visible text is the name |
| 6 | 4.1.2 Name, Role, Value | A | Subject/year/marks pills showed selection by colour only; view switcher was a `tablist` with no tabpanels or arrow keys | `aria-pressed` on pills; switcher is a labelled group with `aria-current` |
| 7 | 1.3.1 / 4.1.2 / 3.3.2 | A | Composer textarea had only a placeholder | `aria-label="Your question or answer"` |
| 8 | 1.4.10 Reflow | AA | At 320px the header overflowed (354px wide) | "New chat" hides below 380px (Home tab remains) |
| 9 | 2.5.8 Target Size (Min) | AA | "View history", "New chat" (17px high) and delete-chat (20x20) | Raised to >= 24px |
| 10 | 2.1.1 Keyboard | A | Flashcard flip control was a `div role=button` with no tabindex or key handler | `tabIndex=0`, Enter/Space flips, `aria-pressed` |
| 11 | 1.3.1 / 2.4.6 | A/AA | No `h1` on conversation or exam screens; duplicate and nested `<main>` landmarks when a game opened | `h1` added ("Conversation", "Exam Papers"); game overlays moved out of `<main>` |
| 12 | 1.1.1 | A | Logo `img` alt repeated the adjacent "Mobic AI" text | Decorative `alt=""` |
| 13 | 2.3.3 (AAA) / good practice | | No reduced-motion handling for most animation | Global `prefers-reduced-motion` rule |

## Passed

- Document language (`en-GB`) and page title.
- Keyboard: all 59 stops in 60 Tab presses are reachable and in visual order; no keyboard trap; Escape closes dialogs.
- 2.4.11 Focus Not Obscured: 40 Tab stops at 390px, none hidden under the new bottom tab bar.
- 1.4.10 Reflow at 320px and 200% zoom (720px): no horizontal scroll.
- 1.4.12 Text Spacing: no clipped or overflowing text with the WCAG override values applied.
- 2.5.7 Dragging: chess can be played by drag **or** by selecting a square; all 64 squares are focusable and labelled ("a8, Black rook").
- 4.1.3 Status Messages: polite live regions exist for loading/results.
- 3.2.6 Consistent Help, 3.3.7 Redundant Entry, 3.3.8 Accessible Authentication: not triggered (no login, CAPTCHA or repeated entry).

## Open items

| Sev | WCAG | Item | Note |
|---|---|---|---|
| Minor | 2.5.3 (A) | 8 chess squares show a rank and a file label ("8a") but are named "a8, Black rook" | Speech-input users saying the visible label may not match. Needs a redesign of the coordinate labels. |
| Minor | 2.5.3 (A) | Flashcard flip control's name ("Flip flashcard") does not contain the visible question text | Naming it from content would read both card faces. |
| Moderate | 2.2.2 (A) | Blitz menu has auto-moving background art (stars, shooting star) lasting longer than 5s with no on-screen pause control | Now stopped under `prefers-reduced-motion`; a visible pause toggle is still recommended. |
| Moderate | 1.4.11 (AA) | Text-field borders (composer, selects) are low contrast (~1.3:1), and the selected-pill state relies on a tint plus a 1px border | Not measured by axe; likely below 3:1. Strengthen borders and add a non-colour cue (e.g. a check). |
| Low | 1.4.11 | Progress-ring track and amber ring stroke are < 3:1 on white | The percentage is also given as text, so no information is lost. |
| Unknown | 1.2.x | YouTube embeds on Practicals: captions and controls not verified | |
| Unknown | all | No screen reader pass | Recommend VoiceOver + NVDA on dashboard, a chat reply, the exam builder and a paper. |
