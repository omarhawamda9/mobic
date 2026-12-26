import { SUBJECT_LIST } from "./subjects";
import { GAMES } from "./games";

export const origin = new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://www.mobicai.com").origin;
export const email = "omarhawamda009@gmail.com";
export const linkedIn = "https://www.linkedin.com/in/omarhawamda/";
export const youtube = "https://www.youtube.com/@mobicai";
export const tools = [
  [
    "/",
    "Free A-Level revision with Mobic AI",
    "Practise exam questions, check your working and track progress across seven A-Level subjects. Mobic AI is an independent revision platform founded by Omar Hawamda in London.",
  ],
  [
    "/chat",
    "AI tutor",
    "Ask a question or upload a photo of your working for a step-by-step explanation. Choose your subject and year before you start.",
  ],
  [
    "/papers",
    "Practice papers",
    "Build a practice paper, work through it under timed conditions and compare your answers with marking points and model answers.",
  ],
  [
    "/practice",
    "Topic practice",
    "Choose a topic and practise exam questions. Review your mistakes and return to the topics that need more work.",
  ],
  [
    "/notes",
    "Revision notes",
    "Browse course topics and read available notes. Mark completed reading on your device.",
  ],
  [
    "/flashcards",
    "Flashcards",
    "Create revision decks and test what you remember before you reveal each answer.",
  ],
  [
    "/practicals",
    "Required practicals",
    "Review AQA Biology and Chemistry practicals, from the variables to control to common sources of error.",
  ],
  ["/games", "Revision games", "Test your recall with timed quizzes, matching games and daily challenges."],
  ...GAMES.filter((g) => g.status === "available").map((g) => [
    g.kind === "content" ? "/games/" + g.id : "/" + g.id,
    g.title,
    g.blurb,
  ]),
].filter(([url], i, all) => all.findIndex(([path]) => path === url) === i);
export const groups = [
  { title: "Study tools", links: [["/revision", "Revision library"], ...tools.slice(1, 8)] },
  { title: "Subjects", links: SUBJECT_LIST.map((s) => ["/revision/" + s.id, s.name]) },
  {
    title: "Mobic AI",
    links: [
      ["/info/about", "About Mobic"],
      ["/info/omar-hawamda", "Omar Hawamda"],
      ["/info/help", "Help and FAQs"],
      ["/info/contact", "Contact"],
      ["/info/feedback", "Send feedback"],
      [youtube, "YouTube"],
      [linkedIn, "LinkedIn"],
    ],
  },
  {
    title: "Legal and access",
    links: [
      ["/info/privacy", "Privacy policy"],
      ["/info/terms", "Terms of use"],
      ["/info/cookies", "Cookies and storage"],
      ["/info/disclaimer", "Educational disclaimer"],
      ["/info/licences", "Licences and credits"],
      ["/info/accessibility", "Accessibility"],
    ],
  },
];
export function meta(path: string, title: string, description: string) {
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      type: "website" as const,
      siteName: "Mobic AI",
      locale: "en_GB",
      url: path,
      title,
      description,
      images: ["/make-every-mark-count.png"],
    },
    twitter: {
      card: "summary_large_image" as const,
      title,
      description,
      images: ["/make-every-mark-count.png"],
    },
  };
}
