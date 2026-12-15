# Design critique: heuristics, IA and copy

Scope: the Mobic AI app as it runs locally (`next dev`), desktop 1440x900 and iPhone 13 (390x844), light
theme. A brand-new student was walked through first run → welcome, name, tour, courses → dashboard →
Exam Papers → Progress → Games → Flashcards → Chat. It also covers a generated paper and a chat error.
Method: Nielsen's 10 heuristics, Laws of UX, an IA review (organisation, labelling, navigation) and a
content review. Accessibility is covered separately in [accessibility-audit.md](accessibility-audit.md)
and is not repeated here.

**Limits:** no API key was set, so tutor replies were not seen (only the error path). One course
(Biology) was used, so behaviour with many courses was checked in the code, not seen. No real students
were tested. Treat severity as a heuristic judgement, and test the top items with 3–5 students.

**Severity:** 4 = blocks the task · 3 = major, causes real difficulty · 2 = minor · 1 = cosmetic.

## Context

- **User:** a UK sixth-former (16–18), often on a phone, revising in short bursts. Uses the app most days
  near exams, so after the first week they are a *perpetual intermediate*.
- **Primary jobs:** (1) get a question explained or an answer marked; (2) sit a practice paper; (3) see what
  to revise next. Games, flashcards and practicals support these.
- **Posture:** a transient tool on mobile (minutes) and a sovereign one on desktop (an hour-long revision
  session). The mobile layout should be optimised for fast in-and-out.

## What works

- **A clear first screen.** The greeting H1, a single "Ask a question / Continue" primary action and "Your
  subjects" pass the 5-second test on desktop.
- **Matches the real world (H2).** Topics carry their spec numbers (3.1, 3.2…), papers look like real AQA
  papers (header box, total marks, time allowed), and grades use A*–U.
- **A good blank slate on Progress.** "Nothing to show yet" explains *why* and offers two next actions.
- **Flat and quiet.** One accent colour, unboxed lists and consistent rules make the main app calm. Keep it.

## Findings, by severity

### Sev 3: Major

**1. Mobile has four navigation controls, and they disagree** · H4 Consistency, Hick's Law, Jakob's Law
On a phone the top bar has a hamburger and a **Chat | Exam Papers** toggle. The bottom bar has
**Home · Papers · Games · Progress · More**. The hamburger and "More" open the same drawer. The labels
clash: the same screen is "Chat" in the toggle and "Home" in the tab bar, and "Exam Papers" up top is
"Papers" below. The top bar is also full (toggle + New chat + settings), which is why "New chat" has to
hide below 380px.
**Fix:** on mobile, make the bottom tab bar the only primary navigation. Remove the top toggle and the
hamburger, and keep the page title plus settings in the top bar. Use one label per destination
everywhere (see #8).

**2. Onboarding is four blocking modals, and asks the one essential question last** · Excise, Goal-gradient, H8
First run is Welcome → Name ("Step 1 of 2") → a 6-slide feature tour ("01 / 06"…"06 / 06", "Launch Mobic
AI ✓") → *another* modal, "Choose your courses", which is required. The step counter promises 2 steps
and then delivers 8 screens. The only question the app truly needs (which courses?) comes after a
marketing tour. The tour's feature-card strip is clipped at the bottom of every slide. The onboarding's
dark, glossy look is also unlike the flat app the student lands in.
**Fix:** two steps: (1) name (optional) and (2) courses + year, then drop them on the dashboard. Make the
tour optional ("Take a 1-minute tour" link) or replace it with first-use hints on each page. If a
counter is kept, it must count every screen.

**3. Onboarding copy is out of date** · H2, trust (Responsible content)
The welcome says "built for A-Level Biology, Chemistry and Mathematics" and the badge says "AQA · Edexcel".
The app offers seven courses, including OCR Computer Science, Physics, Further Maths and Economics. The
Exam Papers slide says "across Biology, Chemistry, and Maths". A Physics or Computer Science student is
told on screen one that the app is not for them.
**Fix:** generate this copy from `lib/subjects` (count and boards), or make it subject-neutral: "Mark-scheme
tutoring, exam papers and revision games for your A-Levels".

**4. Chat errors show technical text and a retry that cannot work** · H9 Error recovery, Proximity
When the server has no key, the student sees **"Server is missing GEMINI_API_KEY."** with **Try again**.
Retrying cannot fix a configuration error. The error sits by the composer, far below the question it
belongs to. The image-retry label "Put it back in the box" doesn't say what it does.
**Fix:** map server errors to student language ("The tutor is unavailable right now. Your question is
saved; try again in a few minutes."). Offer retry only for transient errors (network, 429, 5xx). Show
the error inline under the failed message. Rename the image retry "Re-attach image and try again".

**5. Flashcards and Practicals are separate apps** · H4 Consistency, H3 Control, IA (navigation)
Opening Flashcards replaces the whole app with a "Mobic Flashcards" header and a "Back to Mobic AI"
button. The sidebar is gone, buttons are Title Case ("New Deck", "Study Deck", "Edit / Add Cards"), and the
cards and spacing are styled differently. The subject tabs list **all seven subjects**, ignoring the
student's chosen courses, which every other page respects.
**Fix:** render Flashcards and Practicals inside the main layout, like Games/Progress/Notes. Use the shared
`CoursePicker` and the shared button styles. Keep full-screen only for an active study session (as games
do), with a single "Exit" in a consistent place.

**6. Deleting a chat is instant, with no confirm or undo** · H3 User control, H5 Error prevention
The ✕ on a recent chat (hover-only on desktop) deletes immediately. One stray click loses a marked
conversation. Flashcard decks, by contrast, ask before deleting, so the two behave inconsistently.
**Fix:** keep it one click, but show an "Chat deleted · Undo" toast for ~6s, then commit. Prefer undo over
a confirm dialog.

### Sev 2: Minor

**7. "Home" and "Chat" are the same place** · Mental model, IA (labelling)
The dashboard is the *empty state of a chat*. The sidebar calls it "Chat", the mobile tab bar "Home",
and the logo's label is "home, start a new chat". Once a message is sent, the dashboard disappears, and
the only way back is "New chat". Students looking for "what to revise next" won't think to start a chat.
**Fix:** a separate **Home** destination (dashboard), and **Chat** (or "Ask the tutor") as its own item.
"New chat" then lives inside Chat.

**8. One concept, many labels** · H4, IA (labelling: controlled vocabulary)

| Concept | Labels in use |
|---|---|
| Exam papers | Exam Papers · Papers · Practice papers · Practise · Do a practice paper |
| Notes | Notes · Revision notes |
| Year 13 | Year 13 (Full A-Level) · Year 13 (A-Level) |
| Spec | AQA A-Level Biology (7402) · AQA 7402 · AQA Specification |
| Practicals | Required Practicals · Required practicals |

`page.tsx` hard-codes "Year 13 (Full A-Level)" while `lib/courses.ts` `yearLabel` says "Year 13 (A-Level)".
**Fix:** one word list (e.g. *Home, Ask, Papers, Progress, Notes, Games, Flashcards, Practicals*; *Year 12
(AS)* / *Year 13 (A-Level)*; *AQA Biology 7402*). Always use `yearLabel` and the subject helpers, never
inline strings.

**9. The course can be switched in three places on one screen, and in none on another** · H4, Excise
On desktop Progress/Games/Notes, the sidebar "Subject" pills and the page's "Which course?" pills both
set the same global subject, and the dashboard's subject rows set it too (via `aria-pressed`). Exam
Papers has no picker on the page at all, and Flashcards has its own. With one course, these pickers
show a single choice that does nothing.
**Fix:** one course switcher in the top bar, on every page. Remove the sidebar "Subject" block. Hide the
switcher when only one course is added.

**10. The same numbers appear three times** · H8 Minimalist design
Paper averages appear in the sidebar ("Paper averages"), on the dashboard ("Your subjects" bar + % +
grade) and on Progress. "Add or change your courses" appears twice on the dashboard screen (sidebar and
main column).
**Fix:** remove "Paper averages" from the sidebar (keep "View history" as a link under Progress). Keep
the courses link in one place (the course switcher menu).

**11. On mobile, the composer is always on screen** · Visual hierarchy, Fitts's Law
On the phone dashboard the marks chips and composer are always shown, taking ~25% of the viewport. The
chip row overflows ("6m" is cut off at the edge), and the placeholder wraps and is clipped mid-line. The
big "Ask a question" button only focuses that composer, which is already visible.
**Fix:** on the dashboard, show the composer as a single-line input with no marks row. Reveal the marks
chips once the student starts typing or opens Chat. Shorten the placeholder to "Ask or paste a
question…". Make the chip row scroll horizontally with a fade at the edge.

**12. Paper builder: on mobile the main action is below the fold, and on desktop the layout jumps** · Visibility, Layout stability
On a phone, "Generate paper" sits under nine topic rows and a slider, out of sight. On desktop,
Exam Papers uses a narrower column (`max-w-3xl`) than every other page (`max-w-5xl`). The top bar's
course title therefore moves ~130px sideways each time you switch to or from Papers.
**Fix:** a sticky bottom action bar on mobile ("8 questions · All topics · Generate"). Keep the top bar
at a fixed width on every page; narrow only the paper body.

**13. Games: nine identical primary buttons** · Von Restorff, Visual hierarchy
Every game has the same solid blue "Play" button, so nothing stands out and the Daily Challenge (the
streak driver) has the same weight as everything else.
**Fix:** make the Daily Challenge the single primary button (or a highlighted row). Make the other
"Play" actions secondary (outline or text), or make the whole row clickable.

**14. Marks chips "1m–6m" are ambiguous** · H2
"m" could mean minutes, and the paper timer next door counts minutes. The "Marks" label helps, but only
if it is read.
**Fix:** "1 mark", "2 marks"…, or "Marks: Auto · 1 · 2 · 3 · 4 · 5 · 6".

### Sev 1: Cosmetic

**15. The Progress empty state repeats itself.** Each of the eight topic rows says "Not started" *and* "No
results yet" over an empty bar. That is 24 signals that mean "nothing yet". When there is no data, show
the topic list plainly (name only) and let the right-hand "Nothing to show yet" panel carry the message.

**16. Zero-state stats.** "0 day streak · 0 papers done" greets every new student with zeros. Hide the
stats until there is something to show, or phrase them as a goal ("Do a paper today to start a
streak").

**17. Mixed capitalisation.** Title Case ("View History", "Get Started", "New Deck", "Exam Papers",
"Required Practicals") sits next to sentence case ("New chat", "Generate paper", "Add or change your
courses"). Choose sentence case throughout (matching the UK government style students see elsewhere).

**18. Dev-only overlay.** The Next.js dev badge covers the bottom-left of the sidebar and the mobile
"Home" tab in dev builds. It doesn't appear in production, but hide it (`devIndicators: false`) so
screenshots and reviews aren't misleading.

## Priorities

| Order | Item | Why first | Effort |
|---|---|---|---|
| 1 | #1 Mobile navigation | Most students are on phones; it affects every visit | S |
| 2 | #2, #3 Onboarding | First impression; currently tells most subjects "not for you" | M |
| 3 | #4 Error copy and retry | Students hit it when the API is down or rate-limited | S |
| 4 | #6 Undo delete | Data loss | S |
| 5 | #8, #17 Word list and case | Cheap, and it makes #1, #7 and #9 easier | S |
| 6 | #5 Flashcards/Practicals in layout | Largest consistency gap; bigger refactor | L |
| 7 | #7, #9, #10 Home/Chat split, one course switcher | IA clean-up; do together | M |
| 8 | #11–#16 | Polish | S each |

## Suggested tests

- **First-click test (5 students):** "You want a practice paper on cells." Watch whether they choose the
  top toggle, the tab bar or the drawer. This validates #1.
- **5-second test** on the first welcome screen with a Physics and a Computer Science student. Ask: "Is this
  for you?" This validates #3.
- **Tree test** of the word list in #8 before renaming.

## Status (fixes applied)

Everything above except #5 (Flashcards and Practicals inside the main layout) is fixed in the app:

| # | What changed |
|---|---|
| 1 | Phones have one navigation bar: **Home · Chat · Papers · Progress · More**. The top toggle and hamburger are gone; "More" opens the full menu. |
| 2 | Onboarding is two steps: name ("Step 1 of 2", optional), then courses ("Step 2 of 2"). The tour is optional, in **Settings → Take the tour**, and its clipped card strip is removed. |
| 3 | Welcome and tour copy no longer name only three subjects or two boards. |
| 4 | Server errors are mapped to plain language (`friendlyChatError`), "Try again" only appears when it can help, and the error sits under the question that failed. |
| 6 | Deleting a chat shows "Chat deleted · Undo" for 6 seconds. |
| 7 | **Home** (dashboard) and **Chat** are separate places; the logo goes Home. "New chat" shows only inside a conversation. |
| 8, 17 | One word list: Home, Chat, Papers, Progress, Notes, Games, Flashcards, Required practicals; years always via `yearLabel` ("Year 13 (A-Level)"); sentence case in the main app. |
| 9 | One course switcher in the top bar of every page (plain text with one course). The sidebar "Subject" block and the per-page "Which course?" pickers are removed. |
| 10 | Sidebar "Paper averages" removed; "View paper history" is on Progress. |
| 11 | The composer is only on Chat, not Home. The marks row fades at the edge on phones, and the placeholder is short on phones. |
| 12 | Papers: a sticky "8 questions · All topics · Generate paper" bar on phones; the top bar is the same width on every page. |
| 13 | Games: Daily Challenge is the only solid button; the rest are outline. |
| 14 | Marks chips read "1 mark", "2 marks"… |
| 15 | Untouched topics on Progress show the name only. |
| 16 | Streak and paper counts are hidden until they are above zero. |
| 18 | `devIndicators: false` in `next.config.mjs`. |

Still open: #5 (a larger refactor of `FlashcardsGame.tsx` and `RequiredPracticals.tsx`, including their Title Case
buttons and the all-subjects tabs in Flashcards), and the tour keeps its dark visual style.
