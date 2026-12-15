# Courses

A **course** is one subject the student studies plus the year they are in (Year 12 AS or Year 13 A-Level). Each student chooses their own
list, and the year belongs to the course, so a student can be Year 13 in Maths and Year 12 in Physics.

## What the student sees

- **First run:** after the welcome screens, a "Choose your courses" menu opens. At least one course is required before it can be closed.
- **Adding a course** asks "Which year are you in?" (Year 12 (AS) / Year 13 (A-Level)). Existing courses have **Change year** and **Remove**;
  the last remaining course cannot be removed. Removing a course keeps its saved papers in History.
- **Left menu:** the Subject switcher lists only the added courses, the year switcher is gone, and the line under the pills shows the
  board and year ("AQA Specification · Year 13 (A-Level)"). A text link under it, **Add or change your courses**, opens the menu.
- **Other entry points:** Settings has a "Your courses" section with an **Add or change courses** button, and the dashboard has the same link
  under the subject list.
- The dashboard list and the sidebar "Paper averages" show only added courses. The year used for chat context, paper titles and question
  filtering comes from the active course.

## Existing students

Nobody is forced through the menu. On first load after this shipped, a starting list is built from the subject they had selected (with
the year they had selected) plus any subject they already have saved papers or chats in (with the year of their latest paper there).

## Where it lives

- `lib/courses.ts`: the `Course` type, saving/loading (`mobic.courses.v1` in browser storage) and the migration.
- `components/CoursesModal.tsx`: the menu.
- `app/page.tsx`: state, the first-run prompt, sidebar, dashboard and Settings entry points. `year` is now derived from the active course.

## Not changed yet

The four games (Blitz, Chess, Flashcards, Practicals) and the History filter still list every subject, not just the student's courses.
