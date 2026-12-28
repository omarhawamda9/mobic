import { SUBJECT_LIST } from "./subjects";
import { unitsFor } from "./topics";
import { PRACTICALS_BANK } from "@/data/practicalsbank";
import { loadQuestions } from "./content";

export async function libraryPages() {
  const pages = [
    {
      path: [] as string[],
      title: "A-Level revision library",
      description:
        "Browse free revision materials by exam board, subject and topic, with practice questions, model answers and key terms.",
    },
  ];
  for (const s of SUBJECT_LIST) {
    const questions = await loadQuestions(s.id);
    pages.push({
      path: [s.id],
      title: s.fullName,
      description: "Browse " + s.fullName + " topics, key terms and revision resources for Years 12 and 13.",
    });
    pages.push({
      path: [s.id, "recall"],
      title: s.name + " quick recall",
      description: "Test your " + s.fullName + " knowledge with short questions and answers.",
    });
    for (const { unit, topics } of unitsFor(s.id)) {
      if (!questions.some((q) => topics.some((t) => t.name === q.topic))) continue;
      pages.push({
        path: [s.id, topics[0].id + "-practice"],
        title: s.name + " · " + unit + " practice questions",
        description: s.fullName + " questions, marking points and model answers for " + unit + ".",
      });
    }
    for (const p of PRACTICALS_BANK.filter((p) => p.subject === s.name)) {
      pages.push({
        path: [s.id, p.id.toLowerCase()],
        title: s.name + " practical " + p.number + " — " + p.title,
        description: p.summary,
      });
    }
  }
  return pages;
}
