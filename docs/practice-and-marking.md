# Practice, marking and the study layout

Ideas taken from how other revision sites structure study (topic tree beside the content, one question at a time with marking, strengths with advice), rebuilt in Mobic's own flat style and on Mobic's own content.

## Practice (sidebar: Practise > Practice)
- **Build a test:** tick topics or whole units in the topic tree (with question counts and a progress ring on each), choose question length (short 1 to 3 marks, medium 4 to 6, extended 7+), the number of questions, and optionally only saved questions. Questions the student hasn't answered before come first.
- **One question at a time:** a numbered strip, the question, an answer box, **Mark my answer**, **View answer** (mark scheme and model answer), **Ask about question** (sends it to the tutor), **Save**. Students can also mark themselves after viewing the answer.
- **Tests are saved** on the device, so they can be resumed or reviewed. A topic page's "Practise" button starts a test on that topic, or its whole unit if the topic has fewer than 3 questions.
- **Results feed Progress:** an AI mark is recorded as `practice` (full weight), a self-mark as `selfmark` (a little less). Marking the same question again replaces the result.
- "Difficulty" is not offered yet: the questions have no difficulty labels, only marks. Add a `difficulty` field to questions, then a filter.

## The marking route: POST /api/mark
Marks one answer against the mark scheme in `content/questions`. Input limits: answer 4,000 characters, question 2,500, up to 14 mark points. Origin allow-list and a per-address limit of 20 a minute and 150 a day (`lib/serverGuard.ts`). The student's name is never sent. The answer is treated as data: the prompt tells the model to ignore instructions inside it. Extended answers (6+ marks) use the stronger model and a levels-of-response judgement. Errors are mapped to plain language in the app, and every failure leaves the student able to mark themselves.

Limits to know about: the rate limit is in memory, so on serverless hosting each instance counts separately. Put a shared store or the host's rate limiting in front before a public launch. Answers go to Google's Gemini; the page says so beside the button. AI marking has not been checked against real examiner marks, so calibrate it with a teacher before relying on it.

## Notes
- On wide screens the topic tree sits on the left and the topic's page beside it; on smaller screens the tree is the page and a topic opens on its own page.
- Notes can carry credits in header comments on their first lines: `<!-- written: Name -->`, `<!-- reviewed: Name -->`, `<!-- updated: 2026-12-01 -->`.
- **Help me understand** sends the selected sentence (or the whole topic) to the tutor. **Mark as read** puts a tick in the tree. **Download PDF** prints just the note.

## Progress
Target grade (stored on the device) with a sentence on the gap to the estimate, filters (needs work, getting there, strong, worth a refresh, not started), one line of advice on every practised topic, and **Answer questions** / **Read the notes** straight from a row that needs work.

## Sidebar
Home, Chat, then Revise (Notes, Flashcards), Practise (Practice, Papers, Games, Required practicals) and Diagnose (Progress). On phones the tab bar is Home, Chat, Practice, Progress, More.

## Not done
- Flashcards and Required practicals are still separate full-screen screens with their own styling and a subject list that ignores the student's courses (design critique item 5).
- Saved-question and test data are per device. There are no accounts.
