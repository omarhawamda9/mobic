/** One exam question as stored in content/questions/<subject>.json. `npm run validate` checks every file against this. */
export interface ExamQuestion {
  id: string;
  subject: "biology" | "chemistry" | "maths" | "physics" | "furthermaths" | "computerscience" | "economics";
  year: 12 | 13;
  topic: string;
  marks: number;
  question: string;
  svg?: string;
  modelAnswer: string;
  markScheme: string[];
}
