import subjectsJson from "@/content/subjects.json";

export type Subject =
  | "aqa-biology"
  | "aqa-chemistry"
  | "edexcel-maths"
  | "aqa-physics"
  | "edexcel-further-maths"
  | "ocr-computer-science"
  | "edexcel-economics";
export type Mode = "tutor" | "grader";
export type Role = "user" | "assistant";
export type ModelId = "gemini-3.5-flash-lite" | "gemini-3.8-flash";

/** Full names come from content/subjects.json. */
export const SUBJECT_LABEL = Object.fromEntries(subjectsJson.map((x) => [x.id, x.fullName])) as Record<Subject, string>;

export interface ExaminerResponse {
  specTag: string;
  score: number | null;
  maxMarks: number | null;
  summary: string | null;
  markScheme: string[];
  working: string;
  examinerTraps: string[];
  explanation: string;
  nextSteps: [string, string, string];
}

export interface ChatMessage {
  id: string;
  role: Role;
  content: string;
  data?: ExaminerResponse;
  model?: ModelId;
  createdAt: number;
}

export interface ChatRequest {
  messages: Pick<ChatMessage, "role" | "content">[];
  subject: Subject;
  mode: Mode;
  marks?: number;
  studentAnswer?: string;
}

export interface ChatSuccess {
  ok: true;
  model: ModelId;
  data: ExaminerResponse;
}

export interface ChatFailure {
  ok: false;
  error: {
    code: "RATE_LIMITED" | "BAD_REQUEST" | "BAD_RESPONSE" | "SERVER_ERROR";
    message: string;
    retryAfterSeconds?: number;
  };
}

export type ChatResult = ChatSuccess | ChatFailure;

export interface GradedEntry {
  id: string;
  timestamp: number;
  subject: Subject;
  question: string;
  studentAnswer: string;
  score: number;
  maxMarks: number;
  summary: string;
  specTag: string;
  model: ModelId;
}

export type GradedHistory = GradedEntry[];

/** One answer to be marked against a mark scheme (POST /api/mark). */
export interface MarkRequest {
  subject: Subject;
  question: string;
  marks: number;
  markScheme: string[];
  modelAnswer?: string;
  answer: string;
}

export interface MarkResult {
  ok: true;
  /** whole marks awarded, 0 to marks */
  score: number;
  max: number;
  /** one entry per mark scheme point */
  points: { index: number; awarded: boolean; comment: string }[];
  feedback: string;
  improve: string;
}
export type MarkResponse = MarkResult | ChatFailure;
