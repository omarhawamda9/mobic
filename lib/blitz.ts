import { BLITZ_BANK, type BlitzQuestion } from "@/data/blitzbank";
export type SceneKey = "biology" | "chemistry" | "mathematics" | "physics" | "furthermaths" | "computerscience" | "economics";

export type Mode = "sprint" | "sudden";
export interface PoolQuestion {
  id: string;
  scene: SceneKey;
  topic: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export const SCENES: readonly SceneKey[] = ["biology", "chemistry", "mathematics", "physics", "furthermaths", "computerscience", "economics"];
export const MODES: readonly Mode[] = ["sprint", "sudden"];
export const SPRINT_SECONDS = 60;
export const SUDDEN_SECONDS = 10;
export const MAX_LIVES = 3;
/* ---------- Question bank adapter ---------- */

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function classifyScene(value: string): SceneKey | null {
  const lower = value.trim().toLowerCase();
  if (lower.includes("further")) return "furthermaths";
  if (lower.includes("math")) return "mathematics";
  if (lower.startsWith("bio")) return "biology";
  if (lower.includes("chem")) return "chemistry";
  if (lower.includes("phys")) return "physics";
  if (lower.includes("computer")) return "computerscience";
  if (lower.includes("econ")) return "economics";
  return null;
}

function readText(record: Record<string, unknown>, keys: readonly string[]): string {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "string" && value.trim() !== "") return value;
    if (Array.isArray(value) && value.length > 0 && value.every((item) => typeof item === "string")) {
      return value.join("\n");
    }
  }
  return "";
}

function readOptions(value: unknown): { labels: string[]; keys: string[] } {
  const entries: Array<[string, unknown]> = Array.isArray(value)
    ? value.map((item: unknown, index): [string, unknown] => [String(index), item])
    : isRecord(value)
      ? Object.entries(value)
      : [];
  const labels: string[] = [];
  const keys: string[] = [];
  for (const [key, item] of entries) {
    const label =
      typeof item === "string" || typeof item === "number"
        ? String(item)
        : isRecord(item)
          ? readText(item, ["text", "label", "value"])
          : "";
    if (label !== "") {
      labels.push(label);
      keys.push(key);
    }
  }
  return { labels, keys };
}

function resolveCorrect(record: Record<string, unknown>, labels: string[], keys: string[]): number {
  const fields = ["correctIndex", "answerIndex", "correctOption", "correctAnswer", "answer", "correct"];
  const inRange = (index: number) => Number.isInteger(index) && index >= 0 && index < labels.length;
  for (const field of fields) {
    const value = record[field];
    if (typeof value === "number" && inRange(value)) return value;
    if (typeof value !== "string") continue;
    const exact = labels.indexOf(value);
    if (exact >= 0) return exact;
    const keyed = keys.indexOf(value);
    if (keyed >= 0) return keyed;
    const trimmed = value.trim();
    if (/^[A-Fa-f]$/.test(trimmed)) {
      const index = trimmed.toUpperCase().charCodeAt(0) - 65;
      if (inRange(index)) return index;
    }
    if (/^\d+$/.test(trimmed) && inRange(Number(trimmed))) return Number(trimmed);
  }
  return -1;
}

function normaliseQuestion(entry: BlitzQuestion, subjectHint: string, serial: number): PoolQuestion | null {
  const record: unknown = entry;
  if (!isRecord(record)) return null;
  const scene = classifyScene(readText(record, ["subject"])) ?? classifyScene(subjectHint);
  const prompt = readText(record, ["question", "prompt", "stem", "text"]);
  const { labels, keys } = readOptions(record.options ?? record.choices ?? record.answers);
  const correctIndex = resolveCorrect(record, labels, keys);
  if (!scene || prompt === "" || labels.length < 2 || correctIndex < 0) return null;
  return {
    id: `${String(record.id ?? "q")}-${serial}`,
    scene,
    topic: readText(record, ["topic", "unit", "category"]) || "General",
    prompt,
    options: labels,
    correctIndex,
    explanation: readText(record, ["explanation", "markScheme", "rationale"]),
  };
}

function buildPool(source: unknown): PoolQuestion[] {
  const pool: PoolQuestion[] = [];
  const visit = (node: unknown, subjectHint: string): void => {
    if (Array.isArray(node)) {
      node.forEach((item: unknown) => {
        const question = normaliseQuestion(item as BlitzQuestion, subjectHint, pool.length);
        if (question) pool.push(question);
      });
    } else if (isRecord(node)) {
      Object.entries(node).forEach(([key, value]) => visit(value, key));
    }
  };
  visit(source, "");
  return pool;
}

const QUESTION_POOL: PoolQuestion[] = buildPool(BLITZ_BANK);

// Used only when the bank has no readable question for a subject. The first option is the correct one.
function starter(scene: SceneKey, topic: string, prompt: string, options: string[], explanation: string): PoolQuestion {
  return { id: `starter-${scene}-${topic}`, scene, topic, prompt, options, correctIndex: 0, explanation };
}

const STARTER_QUESTIONS: PoolQuestion[] = [
  starter(
    "biology",
    "DNA replication",
    "Which enzyme joins adjacent DNA nucleotides during semi-conservative replication?",
    ["DNA polymerase", "DNA helicase", "RNA polymerase", "Restriction endonuclease"],
    "DNA polymerase catalyses the formation of phosphodiester bonds between adjacent nucleotides.",
  ),
  starter(
    "biology",
    "Respiration",
    "Where does the Krebs cycle take place?",
    ["Mitochondrial matrix", "Inner mitochondrial membrane", "Cytoplasm", "Chloroplast stroma"],
    "The enzymes of the Krebs cycle are located in the mitochondrial matrix.",
  ),
  starter(
    "chemistry",
    "Molecular shapes",
    "What is the shape of a $\\mathrm{CH_4}$ molecule?",
    ["Tetrahedral", "Trigonal planar", "Pyramidal", "Square planar"],
    "Four bonding pairs and no lone pairs repel to give a tetrahedron with $109.5^\\circ$ bond angles.",
  ),
  starter(
    "chemistry",
    "Moles",
    "How many moles are in $11.0\\,\\mathrm{g}$ of $\\mathrm{CO_2}$ ($M_r = 44.0$)?",
    ["$0.250$", "$0.400$", "$4.00$", "$484$"],
    "$n = m / M = 11.0 / 44.0 = 0.250\\,\\mathrm{mol}$.",
  ),
  starter(
    "chemistry",
    "Oxidation states",
    "What is the oxidation state of manganese in $\\mathrm{MnO_4^-}$?",
    ["$+7$", "$+4$", "$+2$", "$-1$"],
    "Four oxygens give $-8$ and the ion is $-1$, so manganese is $+7$.",
  ),
  starter(
    "mathematics",
    "Differentiation",
    "Differentiate $y = \\sin 2x$ with respect to $x$.",
    ["$2\\cos 2x$", "$\\cos 2x$", "$-2\\cos 2x$", "$\\tfrac{1}{2}\\cos 2x$"],
    "By the chain rule, differentiate the sine and multiply by the derivative of $2x$.",
  ),
  starter(
    "mathematics",
    "Integration",
    "Find $\\int \\frac{1}{x}\\,\\mathrm{d}x$ for $x \\neq 0$.",
    ["$\\ln|x| + c$", "$-\\frac{1}{x^2} + c$", "$x^{-2} + c$", "$e^x + c$"],
    "The standard result is $\\ln|x| + c$.",
  ),
  starter(
    "mathematics",
    "Exponentials",
    "Solve $2^x = 32$.",
    ["$x = 5$", "$x = 4$", "$x = 6$", "$x = 16$"],
    "$32 = 2^5$, so $x = 5$.",
  ),
];

export function bankCountFor(scene: SceneKey): number {
  return QUESTION_POOL.filter((question) => question.scene === scene).length;
}

export function questionsFor(scene: SceneKey): PoolQuestion[] {
  const source = bankCountFor(scene) > 0 ? QUESTION_POOL : STARTER_QUESTIONS;
  return source.filter((question) => question.scene === scene);
}

export function multiplierFor(streak: number): number {
  if (streak >= 10) return 4;
  if (streak >= 6) return 3;
  if (streak >= 3) return 2;
  return 1;
}

export function speedBonus(seconds: number): number {
  if (seconds >= 3) return 0;
  return Math.min(50, Math.ceil(((3 - seconds) / 2) * 50));
}

export type Attempt = [string, number, number];

export function validName(name: unknown): name is string {
  return typeof name === "string" && /^[\p{L}\p{N}][\p{L}\p{N} _-]{1,19}$/u.test(name);
}

/** Recalculate from the dealt questions, checking deck cycles, lives and time.
 * Timings are client-reported, so this is suitable for a casual leaderboard. */
export function scoreRun(scene: SceneKey, mode: Mode, attempts: Attempt[]) {
  const deck = new Map(questionsFor(scene).map(q => [q.id, q]));
  const seen = new Set<string>();
  let score = 0, streak = 0, best = 0, lives = MAX_LIVES, time = SPRINT_SECONDS;
  for (const attempt of attempts) {
    if (!Array.isArray(attempt) || attempt.length !== 3 || !lives || time <= 0) return null;
    const [id, index, seconds] = attempt;
    const q = deck.get(id);
    if (seen.size === deck.size) seen.clear();
    if (!q || seen.has(id) || !Number.isInteger(index) || index < -1 || index >= q.options.length ||
        !Number.isFinite(seconds) || seconds < 0 || seconds > (mode === "sprint" ? time : SUDDEN_SECONDS) + .001) return null;
    seen.add(id);
    const hit = index === q.correctIndex;
    if (hit) {
      best = Math.max(best, ++streak);
      score += 100 * multiplierFor(streak) + (mode === "sudden" ? speedBonus(seconds) : 0);
    } else {
      streak = 0;
      if (mode === "sudden") lives--;
    }
    if (mode === "sprint") time = Math.min(SPRINT_SECONDS, time - seconds + (hit ? 2 : -3));
  }
  return attempts.length > 0 && (mode === "sprint" || !lives) ? { score, streak: best } : null;
}
