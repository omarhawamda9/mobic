import { notices } from "./notices";

export const info: Record<string, { title: string; sections: string[][] }> = {
  about: {
    title: "About Mobic AI",
    sections: [
      [
        "One place to revise",
        "Omar Hawamda founded Mobic AI in London in November 2026. He wanted to solve a familiar problem. Working through a single exam question could mean switching between a paper, a mark scheme, a video and a separate set of notes.",
      ],
      [
        "How Mobic works",
        "Choose your course, practise a topic and check the marking points alongside your answer. If a step is unclear, ask the tutor. Mobic keeps track of your progress on your device so you can see what to revisit next. Short games give you a way to practise between longer sessions.",
      ],
      [
        "Our mission",
        "Mobic is independent and free to use. Our aim is to make high-quality STEM revision easy to access, whatever a student’s budget. The library also covers A-Level Economics.",
      ],
    ],
  },
  "omar-hawamda": {
    title: "Omar Hawamda",
    sections: [
      [
        "Founder of Mobic AI",
        "Omar Hawamda founded Mobic AI in November 2026 in London, United Kingdom. He built the independent A-Level revision platform to bring practice papers, explanations, flashcards and progress tracking together in one place.",
      ],
      [
        "What motivated the project",
        "Omar wanted students to spend less time switching between tabs and more time working through questions. His aim is to make STEM revision enjoyable, easy to follow and free to access.",
      ],
    ],
  },
  help: {
    title: "Help and frequently asked questions",
    sections: [
      [
        "Where should I start?",
        "Choose your subject and year, then open Practice to work on a topic. Use Papers for a longer session. You can change your courses in Settings.",
      ],
      ["Is Mobic free?", "Yes. You can use Mobic’s revision tools for free."],
      [
        "Where is my progress?",
        "Open Progress in the browser you used to study. Clearing site data or leaving private browsing can remove your records. Changing devices does not transfer them.",
      ],
      [
        "Can I use Mobic offline?",
        "After a visit, some saved materials may be available offline. The tutor, AI marking and online games need a connection.",
      ],
      [
        "How do I install Mobic?",
        "Open the phone guide at the bottom of Home or the install option in Settings. On iPhone, open Safari’s Share menu and choose Add to Home Screen.",
      ],
      [
        "What if an answer seems wrong?",
        "Check your specification and ask your teacher. Send the subject, topic and question wording through the feedback form so the answer can be reviewed.",
      ],
    ],
  },
  contact: {
    title: "Contact Mobic AI",
    sections: [
      [
        "General enquiries",
        "Contact Omar Hawamda about Mobic AI, including enquiries from students, teachers and schools. For a correction, feature request or technical problem, use the feedback form.",
      ],
    ],
  },
  feedback: {
    title: "Send feedback",
    sections: [
      [
        "Help improve Mobic",
        "Your message goes directly to Omar Hawamda by email. Please leave out student names, school details and candidate numbers.",
      ],
    ],
  },
  accessibility: {
    title: "Accessibility",
    sections: [
      [
        "Reading preferences",
        "In Settings, open Appearance to adjust text size, spacing, contrast and motion. You can also choose a different reading font.",
      ],
      [
        "Report a barrier",
        "Tell us which page or control was difficult to use and what you expected to happen. If helpful, include the browser or assistive technology you use.",
      ],
    ],
  },
  licences: {
    title: "Licences and credits",
    sections: [
      [
        "Open-source software",
        "Mobic uses Next.js and React for the interface, KaTeX for mathematical notation, react-markdown for formatted text and chess.js for chess rules.",
      ],
      [
        "Type and media",
        "Instrument Sans, Lexend and Atkinson Hyperlegible are distributed under the SIL Open Font License. Linked and embedded videos belong to their respective creators.",
      ],
      [
        "Exam boards",
        "Course names and qualification codes identify the relevant specifications. Mobic is independent of the awarding bodies.",
      ],
    ],
  },
  ...Object.fromEntries(notices.map((n) => [n.label.toLowerCase(), n])),
};
