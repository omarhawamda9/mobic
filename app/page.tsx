"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type CSSProperties,
  type DragEvent,
  type ReactNode,
} from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import "katex/contrib/mhchem";
import { SUBJECT_LABEL, type ChatMessage, type Subject } from "@/types/mobic";
import { BIOLOGY_BANK, type ExamQuestion } from "../data/biologybank";
import { CHEMISTRY_BANK } from "../data/chemistrybank";
import { MATHS_BANK } from "../data/mathsbank";
import BlitzGame from "@/components/BlitzGame";
import ChessRevisionGame from "@/components/ChessRevisionGame";
import NameWelcomeModal from "@/components/NameWelcomeModal";
import FlashcardsGame from "@/components/FlashcardsGame";
import RequiredPracticals from "@/components/RequiredPracticals";


type Year = 12 | 13;
type View = "chat" | "exam" | "blitz" | "chess" | "flashcards" | "practicals";
type ChemPaper = "Paper 1" | "Paper 2" | "Paper 3";
type UIMsg = ChatMessage & { images?: string[] };
type ReplyData = NonNullable<ChatMessage["data"]>;
type Theme = "dark" | "light";
type SavedChat = {
  id: string;
  title: string;
  subject: Subject;
  messages: UIMsg[];
  createdAt: number;
  updatedAt: number;
};
/** One saved practice paper in the grade tracker. */
type PaperRecord = {
  id: string;
  subject: Subject;
  topic: string;
  year: Year;
  score: number;
  totalMarks: number;
  percentage: number;
  grade: string;
  dateISO: string;
};

const SUBJECTS: { id: Subject; label: string }[] = [
  { id: "aqa-biology", label: "Biology" },
  { id: "aqa-chemistry", label: "Chemistry" },
  { id: "edexcel-maths", label: "Maths" },
];
const SPEC: Record<Subject, string> = {
  "aqa-biology": "AQA Specification",
  "aqa-chemistry": "AQA Specification",
  "edexcel-maths": "Edexcel Specification",
};
const BANKS: Record<Subject, readonly ExamQuestion[]> = {
  "aqa-biology": BIOLOGY_BANK,
  "aqa-chemistry": CHEMISTRY_BANK,
  "edexcel-maths": MATHS_BANK,
};
/** The three written papers of AQA A-Level Chemistry (7405). */
const CHEM_PAPERS: ChemPaper[] = ["Paper 1", "Paper 2", "Paper 3"];
/** Title printed at the top of the exam sheet. */
const EXAM_TITLE: Record<Subject, Record<Year, string>> = {
  "aqa-biology": { 12: "AQA AS BIOLOGY (7401)", 13: "AQA A-LEVEL BIOLOGY (7402)" },
  "aqa-chemistry": { 12: "AQA AS CHEMISTRY (7404)", 13: "AQA A-LEVEL CHEMISTRY (7405)" },
  "edexcel-maths": { 12: "EDEXCEL AS MATHEMATICS (8MA0)", 13: "EDEXCEL A-LEVEL MATHEMATICS (9MA0)" },
};
/** June 2026 qualification boundaries (minimum % for each grade, highest first). */
const BOUNDARIES: Record<Subject, [string, number][]> = {
  "aqa-biology": [["A*", 76.5], ["A", 66.9], ["B", 56.2], ["C", 45.4], ["D", 34.6], ["E", 24.2]],
  "aqa-chemistry": [["A*", 78.0], ["A", 66.3], ["B", 54.0], ["C", 42.0], ["D", 30.3], ["E", 18.7]],
  "edexcel-maths": [["A*", 84.3], ["A", 69.3], ["B", 56.3], ["C", 43.3], ["D", 30.7], ["E", 18.0]],
};
const gradeFor = (subject: Subject, pct: number) =>
  BOUNDARIES[subject].find(([, min]) => pct >= min)?.[0] ?? "U";

/** Colour of each grade pill (used in the sidebar, the history modal and the save bar). */
const GRADE_STYLE: Record<string, string> = {
  "A*": "bg-emerald-500/25 text-emerald-300 border-emerald-400/70",
  A: "bg-green-400/15 text-green-300 border-green-400/40",
  B: "bg-yellow-400/15 text-yellow-300 border-yellow-400/45",
  C: "bg-orange-500/20 text-orange-300 border-orange-400/45",
  D: "bg-rose-500/20 text-rose-300 border-rose-400/45",
  E: "bg-red-700/35 text-red-200 border-red-600/60",
  U: "bg-red-950/90 text-red-300 border-red-800/80",
};

/** 30 starter prompts per subject (Year 12 and Year 13); four are sampled at a time. */
const PROMPT_BANK: Record<Subject, string[]> = {
  "aqa-biology": [
    "Explain how the structure of a mitochondrion relates to ATP production",
    "Compare competitive and non-competitive inhibition",
    "Describe the induced-fit model of enzyme action [4 marks]",
    "Why do phospholipids form bilayers but triglycerides do not?",
    "Describe how a protein's primary structure determines its tertiary structure [5 marks]",
    "Teach me semi-conservative replication and the evidence from Meselson and Stahl",
    "Explain what happens to plant and animal cells in solutions of different water potential",
    "Describe how glucose is absorbed by co-transport in the ileum [5 marks]",
    "Catalase released 12 cm³ of oxygen in the first 30 s and 18 cm³ in total by 60 s. Calculate the mean rate for each 30 s interval and explain the change",
    "A root tip sample has 18 cells in mitosis out of 120. Calculate the mitotic index and explain why root tips are used",
    "Explain the roles of T cells and B cells in the immune response [6 marks]",
    "How do monoclonal antibodies work in a pregnancy test?",
    "Explain how the structure of the alveoli increases the rate of gas exchange",
    "Teach me the oxyhaemoglobin dissociation curve and the Bohr effect",
    "Explain the cohesion-tension theory of water transport in the xylem [5 marks]",
    "Why might a base substitution mutation leave a protein unchanged?",
    "Explain how PCR amplifies DNA and why each temperature is used",
    "Explain how antibiotic resistance spreads through natural selection [4 marks]",
    "A habitat has three species with 10, 20 and 30 individuals. Calculate the index of diversity and explain what it shows",
    "Give me a 6 mark question on the light-dependent reaction",
    "Explain how the Calvin cycle uses ATP and reduced NADP",
    "Compare oxidative phosphorylation and substrate-level phosphorylation",
    "Why is net primary production lower than gross primary production?",
    "Describe transmission across a cholinergic synapse [6 marks]",
    "Explain how an action potential travels along a myelinated axon",
    "Teach me the sliding filament theory of muscle contraction",
    "Explain how insulin, glucagon and adrenaline control blood glucose concentration",
    "Explain the role of ADH in osmoregulation [5 marks]",
    "In a population, 16% show a recessive phenotype. Use Hardy-Weinberg to find the frequency of heterozygotes",
    "Explain how transcription factors and epigenetics control gene expression",
  ],
  "aqa-chemistry": [
    "Explain the mechanism for nucleophilic substitution of bromoethane with hydroxide ions",
    "Give me a 6 mark question on Le Chatelier's principle",
    "How would I convert propan-1-ol into propylamine?",
    "Explain the trend in first ionisation energy across Period 3, including the exceptions",
    "Magnesium is 79% ²⁴Mg, 10% ²⁵Mg and 11% ²⁶Mg. Calculate its relative atomic mass and explain how TOF mass spectrometry measures abundance",
    "Predict and explain the shapes and bond angles of NH₃, BF₃ and SF₆",
    "Explain why water has a higher boiling point than hydrogen sulfide [3 marks]",
    "25.0 cm³ of NaOH is neutralised by 21.40 cm³ of 0.100 mol dm⁻³ HCl. Calculate the NaOH concentration",
    "Teach me Hess's law using an enthalpy cycle",
    "Burning 0.40 g of ethanol raised the temperature of 100 g of water by 21.0 °C. Calculate the enthalpy of combustion and explain why it differs from the data book value",
    "Explain how a catalyst increases reaction rate using a Maxwell-Boltzmann distribution [4 marks]",
    "Explain the trend in reducing power of halide ions with concentrated sulfuric acid",
    "How do I test for sulfate, halide and ammonium ions?",
    "Explain the free-radical substitution of methane with chlorine",
    "Explain why 2-bromopropane is the major product when HBr reacts with propene [5 marks]",
    "How can I distinguish primary, secondary and tertiary alcohols in the lab?",
    "Teach me E/Z isomerism using but-2-ene",
    "Compare substitution and elimination when halogenoalkanes react with potassium hydroxide",
    "Explain how a Born-Haber cycle is used to find lattice enthalpy",
    "Why does Gibbs free energy decide whether a reaction is feasible?",
    "Doubling [A] doubles the rate and doubling [B] quadruples it. Deduce the rate equation and the units of k",
    "Explain how to find activation energy from an Arrhenius plot",
    "Give me a 5 mark Kp calculation",
    "Calculate the pH of 0.100 mol dm⁻³ ethanoic acid (Ka = 1.74 × 10⁻⁵ mol dm⁻³) and state your assumptions",
    "Explain how a buffer solution resists changes in pH [4 marks]",
    "How do standard electrode potentials predict whether a redox reaction is feasible?",
    "Why are transition metal complexes coloured?",
    "Plan a synthesis of phenylamine from benzene, giving reagents and conditions",
    "Explain why KCN and dilute acid react with ethanal to give a racemic product [5 marks]",
    "An ester C₄H₈O₂ has ¹H NMR peaks at δ 1.3 (triplet, 3H), δ 2.0 (singlet, 3H) and δ 4.1 (quartet, 2H). Identify it and explain why",
  ],
  "edexcel-maths": [
    "Find the stationary point of y = x² ln x and determine its nature",
    "Prove by contradiction that √2 is irrational",
    "Solve 2x² − 5x − 3 > 0, giving your answer in set notation",
    "Find the values of k for which x² + kx + 9 = 0 has two distinct real roots [3 marks]",
    "Teach me how to complete the square and use it to sketch a quadratic",
    "Use the factor theorem to fully factorise x³ − 4x² + x + 6",
    "Find the tangent to the circle x² + y² = 25 at the point (3, 4) [4 marks]",
    "Expand (2 + 3x)⁵ in ascending powers of x up to the x³ term",
    "Solve 2sin²x + cos x − 1 = 0 for 0° ≤ x < 360°",
    "Solve 3²ˣ − 10(3ˣ) + 9 = 0",
    "Differentiate x³ − 2x from first principles [4 marks]",
    "Find the area enclosed between the curve y = 4x − x² and the x-axis",
    "How do logarithms turn y = abˣ into a straight-line graph?",
    "Given a = 3i − 4j and b = i + 5j, find the magnitude and direction of a + 2b",
    "A ball is thrown vertically upwards at 14.7 m s⁻¹. Find its maximum height and the time taken to return",
    "Masses of 3 kg and 5 kg hang over a smooth pulley. Find the acceleration and the tension [5 marks]",
    "Given X ~ B(20, 0.3), find P(X ≤ 4) and explain the method",
    "Teach me how to carry out a binomial hypothesis test with an example",
    "Heights are modelled by N(170, 8²) in cm. Find P(X > 182) and explain how to standardise",
    "Give me a 5 mark integration by parts question",
    "Use the substitution u = 1 + x² to find ∫ x√(1 + x²) dx",
    "Write (5x + 1) / ((x − 1)(x + 2)) in partial fractions and integrate it",
    "Solve dy/dx = xy given that y = 2 when x = 0 [5 marks]",
    "A curve has parametric equations x = t², y = 2t. Find the equation of the normal at t = 2",
    "Find dy/dx for x² + xy + y² = 7 at the point (1, 2)",
    "Explain the Newton-Raphson method and when it can fail",
    "Write 3 sin θ + 4 cos θ in the form R sin(θ + α) and state its maximum value [4 marks]",
    "A geometric series has first term 12 and common ratio 2/3. Find the sum to infinity and explain why it converges",
    "Use the first three terms of the expansion of √(1 + 4x) to estimate √1.04",
    "P(A) = 0.4, P(B) = 0.5 and P(A ∪ B) = 0.7. Find P(A | B) and test whether A and B are independent",
  ],
};
const PROMPTS_SHOWN = 4;
/** Random sample (Fisher-Yates), avoiding the prompts currently on screen. Client-side only. */
const samplePrompts = (bank: string[], avoid: string[]): string[] => {
  const pool = bank.filter((p) => !avoid.includes(p));
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, PROMPTS_SHOWN);
};
const IMAGE_ONLY_PROMPT = "Here is my image. Answer the question in it, or mark my work if it shows my own attempt.";
const CHATS_KEY = "mobic.chats.v1";
const SETTINGS_KEY = "mobic.settings.v1";
const PAPERS_KEY = "mobic_paper_history_v1";
const MAX_CHATS = 50;
const MAX_PAPERS = 500;
const MAX_IMAGES = 4;
const MAX_IMAGE_SIDE = 1280;
const JPEG_QUALITY = 0.8;

const SUBJECT_EMOJI: Record<Subject, string> = { "aqa-biology": "B", "aqa-chemistry": "Ch", "edexcel-maths": "∑" };
const SUBJECT_TINT: Record<Subject, string> = {
  "aqa-biology": "bg-emerald-500/15 text-emerald-500",
  "aqa-chemistry": "bg-amber-500/15 text-amber-500",
  "edexcel-maths": "bg-sky-500/15 font-bold text-sky-500",
};
const SUBJECT_CARDS: { id: Subject; name: string; code: string }[] = [
  { id: "aqa-biology", name: "Biology", code: "AQA 7402" },
  { id: "aqa-chemistry", name: "Chemistry", code: "AQA 7405" },
  { id: "edexcel-maths", name: "Maths", code: "Edexcel 9MA0" },
];

type Contact = { label: string; value: string; href: string; external?: boolean };

/** Public contact details shown in Settings. Delete a line to stop showing it. */
const CONTACTS: Contact[] = [
  { label: "Email", value: "omarhawamda009@gmail.com", href: "mailto:omarhawamda009@gmail.com" },
  { label: "LinkedIn", value: "linkedin.com/in/omarhawamda", href: "https://www.linkedin.com/in/omarhawamda/", external: true },
];

/** Every neutral colour in the app comes from these variables. */
const THEMES: Record<Theme, Record<string, string>> = {
  dark: {
    colorScheme: "dark",
    "--m-primary-rgb": "69 96 216",
    "--m-primary-light-rgb": "122 146 240",
    "--m-canvas": "#0B1226",
    "--m-sidebar": "#0E1630",
    "--m-surface": "#141E3D",
    "--m-text": "#ECECEF",
    "--m-heading": "#FFFFFF",
    "--m-muted": "#A1A1AA",
    "--m-faint": "#8B8B94",
    "--m-border": "rgba(157,180,255,0.16)",
    "--m-border-strong": "rgba(255,255,255,0.22)",
    "--m-divider": "rgba(255,255,255,0.08)",
    "--m-box": "rgba(255,255,255,0.03)",
    "--m-track": "rgba(255,255,255,0.10)",
    "--m-code-bg": "#0B1226",
    "--m-btn": "#ECECEF",
    "--m-btn-text": "#09090B",
    "--m-accent-text": "#9DB4FF",
    "--m-error-bg": "#2A1414",
    "--m-error-border": "#5B2626",
    "--m-error-text": "#FCA5A5",
  },
  light: {
    colorScheme: "light",
    "--m-primary-rgb": "59 91 219",
    "--m-primary-light-rgb": "76 110 245",
    "--m-canvas": "#F4F6FB",
    "--m-sidebar": "#FFFFFF",
    "--m-surface": "#FFFFFF",
    "--m-text": "#111827",
    "--m-heading": "#111827",
    "--m-muted": "#374151",
    "--m-faint": "#5F6673",
    "--m-border": "rgba(17,24,39,0.14)",
    "--m-border-strong": "rgba(17,24,39,0.35)",
    "--m-divider": "rgba(17,24,39,0.10)",
    "--m-box": "#E9EEF8",
    "--m-track": "rgba(17,24,39,0.10)",
    "--m-code-bg": "#F3F4F6",
    "--m-btn": "#111827",
    "--m-btn-text": "#FFFFFF",
    "--m-accent-text": "#2F4AB8",
    "--m-error-bg": "#FEF2F2",
    "--m-error-border": "#FECACA",
    "--m-error-text": "#991B1B",
  },
};

/** Keeps Markdown, code and KaTeX readable in both themes, keeps the exam sheet dark-on-white, and sets up printing. */
const THEME_CSS = `
[data-mobic] .md :is(p, li, strong, em, del, blockquote, th, td, a, .katex) { color: var(--m-text) !important; }
[data-mobic] .md :is(h4, h5, h6) { color: var(--m-heading) !important; }
[data-mobic] .md li::marker { color: var(--m-muted); }
[data-mobic] .md a { text-decoration: underline; }
[data-mobic] .md blockquote { border-left: 3px solid var(--m-border-strong); padding-left: 14px; }
[data-mobic] .md code { background: var(--m-code-bg) !important; color: var(--m-text) !important; border: 1px solid var(--m-divider); border-radius: 6px; padding: 0.1em 0.35em; font-size: 0.88em; }
[data-mobic] .md pre { background: var(--m-code-bg) !important; border: 1px solid var(--m-divider); border-radius: 12px; padding: 14px 16px; overflow-x: auto; }
[data-mobic] .md pre code { background: transparent !important; border: 0; padding: 0; }
[data-mobic] .md .katex-display { overflow-x: auto; overflow-y: hidden; padding: 2px 0; }
[data-mobic] .paper, [data-mobic] .paper .font-sans { font-family: Arial, Helvetica, sans-serif; }
[data-mobic] .paper .md :is(p, li, strong, em, del, blockquote, th, td, a, h4, .katex) { color: #0a0a0a !important; }
[data-mobic] .paper .md strong { font-weight: 700; }
[data-mobic] .paper .md li::marker { color: #0a0a0a; }
[data-mobic] .paper .md code { background: #f5f5f5 !important; color: #0a0a0a !important; border: 1px solid #e5e5e5; }
[data-mobic] .paper .md table { border-collapse: collapse; }
[data-mobic] .paper .md :is(th, td) { border: 1px solid #a3a3a3; padding: 2px 8px; }
[data-theme="light"] .m-grade { background-color: #111114 !important; }
@media print {
  html, body { background: #fff !important; }
  [data-mobic] { display: block !important; height: auto !important; }
  [data-mobic] main, [data-mobic] .m-scroll { display: block !important; height: auto !important; overflow: visible !important; padding: 0 !important; }
  [data-mobic] .paper { border: 0 !important; box-shadow: none !important; max-width: none !important; padding: 0 !important; }
  [data-mobic] .m-q { break-inside: avoid; }
}
`;

/**
 * Resizes to at most 1280px on the longest side and re-encodes as JPEG (quality 0.8),
 * so each photo is roughly 150-250 KB and four always fit in one request.
 */
const compressImage = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) return reject(new Error("Canvas unavailable"));
      // JPEG has no transparency: paint white first so transparent screenshots do not turn black.
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      let out = canvas.toDataURL("image/jpeg", JPEG_QUALITY);
      // safety net for unusually detailed photos only
      if (out.length > 900_000) out = canvas.toDataURL("image/jpeg", 0.6);
      if (out.startsWith("data:image/jpeg")) resolve(out);
      else reject(new Error("Could not encode image"));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not read image"));
    };
    img.src = url;
  });

const copyText = async (text: string): Promise<boolean> => {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {}
  // fallback for browsers that block the Clipboard API
  try {
    const box = document.createElement("textarea");
    box.value = text;
    box.style.position = "fixed";
    box.style.opacity = "0";
    document.body.appendChild(box);
    box.select();
    const ok = document.execCommand("copy");
    box.remove();
    return ok;
  } catch {
    return false;
  }
};
const uid = () => crypto.randomUUID();
const toInline = (u: string) => {
  const m = /^data:(.+?);base64,(.*)$/.exec(u);
  return m ? { mimeType: m[1], data: m[2] } : null;
};
const titleFrom = (msgs: UIMsg[]) => {
  const t = (msgs.find((m) => m.role === "user")?.content ?? "New chat").replace(/\s+/g, " ").trim();
  return t.length > 60 ? t.slice(0, 57) + "..." : t || "New chat";
};
const stripImages = (msgs: UIMsg[]): UIMsg[] => msgs.map((m) => (m.images ? { ...m, images: undefined } : m));
const persistChats = (list: SavedChat[]) => {
  for (const n of [MAX_CHATS, 20, 8, 3]) {
    try {
      localStorage.setItem(CHATS_KEY, JSON.stringify(list.slice(0, n)));
      return;
    } catch {}
  }
};

/** LaTeX commands starting with "n" that must keep their backslash (not turned into a newline). */
const TEX_N =
  "eq|u|abla|e|ot|otin|i|eg|earrow|warrow|leq|geq|less|gtr|mid|parallel|subseteq|supseteq|subset|supset|sim|cong|vdash|Vdash|atural|ewline|ormalsize|o|exists|prec|succ|leftarrow|rightarrow|Leftarrow|Rightarrow|leftrightarrow|Leftrightarrow|plus";
const LITERAL_NL = new RegExp(`\\\\n(?!(?:${TEX_N})(?![a-zA-Z]))`, "g");

/**
 * Bare LaTeX command names that are repaired inside $...$ and $$...$$.
 * A command is recognised when it is not glued to a preceding letter and not followed by a letter,
 * so "lim_{...}", "sin3x", "3theta" and "frac{...}" are all repaired.
 */
const TEX_WORDS =
  "frac|sqrt|pi|theta|alpha|beta|gamma|delta|Delta|sigma|mu|lambda|omega|phi|rho|tau|epsilon|sin|cos|tan|sec|csc|cot|arcsin|arccos|arctan|ln|log|int|sum|prod|lim|infty|times|div|pm|mp|leq|geq|le|ge|neq|approx|equiv|propto|cdot|ldots|cdots|mathrm|text|mathbf|overrightarrow|bar|hat|vec|left|right";
const BARE_CMD = new RegExp(`(?<![a-zA-Z\\\\])(${TEX_WORDS})(?![a-zA-Z])(\\d?)`, "g");
/** "\\mathbf{i}" (two backslashes = a KaTeX line break) -> "\mathbf{i}". */
const DOUBLE_BS = new RegExp(`(?<!\\\\)\\\\\\\\(?=(?:${TEX_WORDS}|to|ce)(?![a-zA-Z]))`, "g");
/** "$...$" (not currency such as "$5") and "$$...$$". */
const MATH_SPAN = /\$\$[\s\S]*?\$\$|\$(?=\S)[^$\n]*?(?<=\S)\$(?!\d)/g;
/** Text inside these commands is prose or chemistry, so bare words there are left alone (a lost backslash is put back). */
const TEX_PROSE = /(?:\\|(?<![a-zA-Z]))(?:textbf|textit|text|mathrm|ce)\{[^{}]*\}/g;
/** "fracmathrmdymathrmdx" -> dy/dx, "fracmathrmd^2ymathrmdx^2" -> d²y/dx² (only when no braces were left). */
const DERIV =
  /(?:\\|(?<![a-zA-Z]))frac\s*(?:\\?mathrm\{?d\}?|d)(\^\{?2\}?)?\s*([a-zA-Z])\s*(?:\\?mathrm\{?d\}?|d)\s*([a-zA-Z])(\^\{?2\}?)?/g;
/** "fracsin3xx(1+2x)" -> numerator "sin 3x", denominator "x(1+2x)". */
const TRIG_FRAC =
  /(?:\\|(?<![a-zA-Z]))frac(sin|cos|tan|ln|log)(\d*[a-zA-Z])(\d*[a-zA-Z](?:\^\{?\d+\}?)?(?:\([^()]*\))*)/g;
/** "frac2pi3" -> numerator "2pi", denominator "3"; "fracpi4" -> pi over 4; "frac12" -> 1 over 2. */
const COLLAPSED_FRAC =
  /(?:\\|(?<![a-zA-Z]))frac(\d+pi|\d+|pi|[a-zA-Z])(\d+pi|\d+|pi|[a-zA-Z])(?![a-zA-Z0-9{])/g;
const fracPart = (t: string): string => t.replace(/pi$/, "\\pi");
/** "overrightarrowOA" -> \overrightarrow{OA}. */
const ARROW = /(?:\\|(?<![a-zA-Z]))overrightarrow\s*([A-Z]{1,2})(?![a-zA-Z])/g;
/** "mathbfi" -> \mathbf{i}; "mathrmd" -> \mathrm{d}. Forms that already have braces are not touched. */
const BOLD = /(?:\\|(?<![a-zA-Z]))mathbf([a-zA-Z0-9])/g;
const ROMAN = /(?:\\|(?<![a-zA-Z]))mathrm([a-zA-Z])/g;
/** "xto0", "xtoinfty", "x to -2" -> "x \to ...". */
const ARROW_TO = /(?<![a-zA-Z\\])([a-zA-Z])\s*to(?=\s*(?:[-+]?\s*\d|\\?infty))/g;
/** "sinx", "cosx", "lnx" (function glued to one variable). "tanh"/"sinh" are left alone. */
const TRIG_ONE = /(?<![a-zA-Z\\])(sin|cos|tan|sec|csc|cot|ln|log)(?=[a-gi-z](?![a-zA-Z]))/g;
/** The subscript of a limit: \lim_{...}. */
const LIM_SUB = /(\\lim_\{)([^{}]*(?:\{[^{}]*\}[^{}]*)*)(\})/g;

/** Repairs one math span: control characters, lost backslashes, collapsed fractions and lost braces. */
const fixMath = (span: string): string => {
  const kept: string[] = [];
  let s = span
    // inside maths a control character can only be a mangled "\f", "\b", "\a", "\t" or "\r"
    .replace(/\x0c/g, "\\f")
    .replace(/\x08/g, "\\b")
    .replace(/\x07/g, "\\a")
    .replace(/\t(?=[a-zA-Z])/g, "\\t")
    .replace(/\r(?=[a-zA-Z])/g, "\\r");
  // "\\mathbf" / "\\mathrm" (a line break glued to a command name) -> single backslash
  s = s.replace(DOUBLE_BS, "\\");
  // derivatives first: they contain "mathrm", which the prose guard below would otherwise freeze
  s = s.replace(
    DERIV,
    (_m, e1: string | undefined, y: string, x: string, e2: string | undefined) =>
      `\\frac{\\mathrm{d}${e1 ? "^2" : ""}${y}}{\\mathrm{d}${x}${e2 ? "^2" : ""}}`,
  );
  s = s.replace(TEX_PROSE, (x) => `\u0000${kept.push(x.startsWith("\\") ? x : `\\${x}`) - 1}\u0000`);
  s = s.replace(TRIG_FRAC, (_m, f: string, num: string, den: string) => `\\frac{\\${f} ${num}}{${den}}`);
  s = s.replace(COLLAPSED_FRAC, (_m, a: string, b: string) => `\\frac{${fracPart(a)}}{${fracPart(b)}}`);
  s = s.replace(/(\d)pi(?![a-zA-Z])/g, "$1\\pi");
  s = s.replace(ARROW, "\\overrightarrow{$1}");
  s = s.replace(BOLD, "\\mathbf{$1}");
  s = s.replace(ROMAN, "\\mathrm{$1}");
  s = s.replace(ARROW_TO, "$1 \\to ");
  s = s.replace(TRIG_ONE, "\\$1 ");
  s = s.replace(BARE_CMD, (_m, w: string, d: string) => `\\${w}${d ? ` ${d}` : ""}`);
  // inside \lim_{...}: "x to a" -> "x \to a"
  s = s.replace(
    LIM_SUB,
    (_m, a: string, b: string, c: string) => a + b.replace(/(?<![a-zA-Z\\])([a-zA-Z])\s*to\s*/g, "$1 \\to ") + c,
  );
  return s.replace(/\u0000(\d+)\u0000/g, (_m, i: string) => kept[Number(i)]);
};

/**
 * Display maths ($$...$$) only: over-escaped line breaks go down to "\\", and stray "$" signs
 * inside \text{...} are removed so KaTeX does not give up and print red raw LaTeX.
 */
const fixDisplay = (span: string): string =>
  span
    // 3+ backslashes -> "\\" (a line break); an odd run before a letter keeps one backslash for the command
    .replace(/\\{3,}/g, (run: string, off: number, all: string) =>
      run.length % 2 === 1 && /[a-zA-Z]/.test(all[off + run.length] ?? "") ? "\\\\\\" : "\\\\",
    )
    .replace(/\\text\{([^{}]*)\}/g, (_m, inner: string) => `\\text{${inner.replace(/(?<!\\)\$/g, "")}}`);

/** Restores LaTeX commands eaten by JSON escapes and turns literal "\n" text into real line breaks. */
const fixTex = (s: string): string =>
  s
    // control characters left behind by JSON escapes: put back the backslash AND the swallowed letter
    .replace(/\t(?=ext\{|imes|heta|ilde|riangle|au(?![a-z])|an(?![a-z])|o(?![a-z]))/g, "\\t")
    .replace(/\f(?=rac|orall|lat)/g, "\\f")
    .replace(/\x08(?=eta|ar\b|ar\{|inom|egin|ullet|oldsymbol|ig(?![a-z])|ot(?![a-z]))/g, "\\b")
    .replace(/\r(?=ightarrow|ightleftharpoons|ho(?![a-z])|ight|ceil|m\{)/g, "\\r")
    .replace(/\x07(?=lpha|pprox|ngle|rrow)/g, "\\a")
    .replace(/\n(?=eq(?![a-z])|abla)/g, "\\n")
    // "$$ ... $" (display opened with two dollars, closed with one): close it properly
    .replace(
      /(^|\n)([ \t]*)\$\$(?!\$)([^$]+?)\$(?!\$)[ \t]*\|?(?=[ \t]*(?:\n|$))/g,
      (_m, nl: string, ws: string, body: string) => nl + ws + "$$" + body.trim() + "$$",
    )
    // inside $...$ and $$...$$: control characters, lost backslashes and braces, collapsed fractions
    .replace(MATH_SPAN, (m) => (m.startsWith("$$") ? fixDisplay(fixMath(m)) : fixMath(m)))
    // broken commands, with or without a stray backslash: ext{ \ext{ rac{ \rac{ ce{
    .replace(/(^|[^a-zA-Z\\])\\*ext\{/g, "$1\\text{")
    .replace(/(^|[^a-zA-Z\\])\\*rac\{/g, "$1\\frac{")
    .replace(/(^|[^a-zA-Z\\])ce\{/g, "$1\\ce{")
    // double carets
    .replace(/\^\^/g, "^")
    // literal backslash-n text -> real newline (keeps \neq, \nu, \nabla, ...)
    .replace(LITERAL_NL, "\n")
    // headings jammed mid-paragraph: start them on a new paragraph (##-####, or a single # after punctuation)
    .replace(/([^\n#\\])[ \t]*\n?[ \t]*(?=#{2,4}[ \t])/g, "$1\n\n")
    .replace(/([.!?:])[ \t]*(?=#[ \t])/g, "$1\n\n")
    // blank line after every heading line
    .replace(/^(#{1,4}[ \t]+[^\n]+)\n(?!\n)/gm, "$1\n\n")
    // tutor section labels always start a fresh paragraph and are followed by a blank line
    .replace(/([^\n])[ \t]*\n?[ \t]*(?=\*\*(?:Examiner traps|Step-by-step working)\*\*)/g, "$1\n\n")
    .replace(/(\*\*(?:Examiner traps|Step-by-step working)\*\*)[ \t]*\n?(?!\n)/g, "$1\n\n");

const katexOpts = { strict: false, throwOnError: false };

/* ---------- Exam papers: data helpers ---------- */

type NPart = { label: string; text: string; marks: number };
type NQ = {
  key: string;
  id: string;
  topic: string;
  year: number;
  marks: number;
  stem: string;
  parts: NPart[];
  model: string;
  ms: string[];
  svg: string;
  /** AQA 7405 papers this question can appear on (Chemistry only). */
  papers?: ChemPaper[];
};
type PaperMeta = { subject: Subject; year: Year; topics: string[]; paper: ChemPaper | null; total: number };

const asText = (v: unknown): string =>
  typeof v === "string" ? v : Array.isArray(v) ? v.map(String).join("\n\n") : v == null ? "" : String(v);
const asLines = (v: unknown): string[] =>
  Array.isArray(v) ? v.map(String).filter(Boolean) : typeof v === "string" ? v.split(/\n+/).filter(Boolean) : [];
const asNum = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const asPapers = (v: unknown): ChemPaper[] | undefined =>
  Array.isArray(v) ? v.filter((x): x is ChemPaper => CHEM_PAPERS.includes(x as ChemPaper)) : undefined;

/** Reads a bank question into one flat shape. Tolerant of optional fields (parts, totalMarks, ...). */
const toNQ = (q: ExamQuestion, i: number): NQ => {
  const r = q as unknown as Record<string, unknown>;
  const rawParts = r.parts ?? r.subParts ?? r.subparts;
  const parts: NPart[] = Array.isArray(rawParts)
    ? rawParts.map((p, j) => {
        const o = (p ?? {}) as Record<string, unknown>;
        const raw = asText(o.label ?? o.part ?? o.id).trim() || String.fromCharCode(97 + j);
        return {
          label: raw.replace(/^\(?([^)]*)\)?$/, "($1)"),
          text: asText(o.question ?? o.text ?? o.stem ?? o.prompt),
          marks: asNum(o.marks),
        };
      })
    : [];
  const y = asNum(r.year);
  const bankId = asText(r.id);
  return {
    key: `${bankId || "q"}-${i}`,
    id: bankId || `q-${i}`,
    topic: asText(r.topic).trim(),
    year: y === 1 ? 12 : y === 2 ? 13 : y || 12,
    marks: asNum(r.marks ?? r.totalMarks) || parts.reduce((s, p) => s + p.marks, 0),
    stem: asText(r.question ?? r.stem ?? r.text ?? r.prompt),
    parts,
    model: asText(r.modelAnswer),
    ms: asLines(r.markScheme),
    svg: asText(r.svg).trim(),
    papers: asPapers(r.papers),
  };
};

/** Biology uses the topic number (3.1-3.4 = Year 12, 3.1-3.8 = Year 13); other subjects use the year field. */
const inYear = (subject: Subject, year: Year, q: NQ): boolean => {
  if (subject === "aqa-biology") {
    const m = /^\s*3\.(\d+)/.exec(q.topic);
    if (m) return Number(m[1]) <= (year === 12 ? 4 : 8);
  }
  return q.year <= year;
};

const shuffled = <T,>(a: T[]): T[] => {
  const x = [...a];
  for (let i = x.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [x[i], x[j]] = [x[j], x[i]];
  }
  return x;
};

/** ~25% short (1-2 marks), ~50% medium (3-4), ~25% long (5+); tops up from what is left; sorted low to high marks. */
const buildPaper = (pool: NQ[], n: number): NQ[] => {
  const want = Math.min(n, pool.length);
  const short = shuffled(pool.filter((q) => q.marks <= 2));
  const medium = shuffled(pool.filter((q) => q.marks >= 3 && q.marks <= 4));
  const long = shuffled(pool.filter((q) => q.marks >= 5));
  const nS = Math.round(want * 0.25);
  const nL = Math.round(want * 0.25);
  const nM = want - nS - nL;
  const picked = [...short.splice(0, nS), ...medium.splice(0, nM), ...long.splice(0, nL)];
  if (picked.length < want) picked.push(...shuffled([...short, ...medium, ...long]).slice(0, want - picked.length));
  return picked.sort((a, b) => a.marks - b.marks);
};

/* ---------- Exam papers: layout helpers ---------- */

/** A trailing "[2 marks]" / "(Total 5 marks)" written inside the question text. */
const TEXT_MARKS =
  /(?:^|\s+)(\*\*)?[[(]\s*(?:total\s*:?\s*)?(\d{1,2})\s*marks?\s*[\])]\1\s*$/i;

/** Blank answer lines: only underscores or dot leaders, or an "Answer: ____" line. */
const BLANK_RUN = /(?:\\?_){3}|\.{5}|…{2}/;
const ONLY_BLANKS = /^(?:\\_|[_.…\s])+$/;
const ANSWER_LINE = /^\s*(?:final\s+)?answer\b[^_\n]*(?:\\?_){3}/i;
const LINE_NUMBER = /^\s*\d{1,2}[.):]?\s+/;
const TRAILING_BLANKS = /\s*(?:(?:\\?_){5,}|\.{5,}|…{2,})\s*$/;

const cleanText = (s: string): string =>
  fixTex(s)
    .split("\n")
    .flatMap((line) => {
      const tag = TEXT_MARKS.exec(line);
      const body = tag ? line.slice(0, tag.index) : line;
      const bare = body.replace(LINE_NUMBER, "");
      const blank = (BLANK_RUN.test(bare) && ONLY_BLANKS.test(bare)) || ANSWER_LINE.test(body);
      // drop the writing line, but keep any mark allocation printed on it
      if (blank) return tag ? [tag[0].trim()] : [];
      return [body.replace(TRAILING_BLANKS, "") + (tag ? tag[0] : "")];
    })
    .join("\n")
    .trim();

const splitMarks = (s: string): { text: string; marks: number } => {
  const m = TEXT_MARKS.exec(s);
  return m ? { text: s.slice(0, m.index).trim(), marks: Number(m[2]) } : { text: s, marks: 0 };
};

/** Removes the mark tags from the end of some text. In "[3 marks] [8 marks]" the second is the question total. */
const takeMarks = (s: string): { text: string; marks: number; total: number } => {
  const outer = splitMarks(s);
  const inner = splitMarks(outer.text);
  return inner.marks ? { text: inner.text, marks: inner.marks, total: outer.marks } : { ...outer, total: 0 };
};

/** Hides maths from the splitters. The length is unchanged, so positions still match the original. */
const maskMath = (s: string): string =>
  s.replace(/\$\$[\s\S]*?\$\$|\$[^$\n]*\$/g, (m) => "~".repeat(m.length));

const startsLine = (s: string, i: number): boolean => /(^|\n)[ \t]*$/.test(s.slice(0, i));

type Segment = { label: string; text: string };
type Hit = { start: number; end: number; reopen: string };

/** The text belonging to each label: from the end of that label to the start of the next one. */
const textAfter = (s: string, hits: Hit[], i: number): string =>
  (hits[i].reopen + s.slice(hits[i].end, hits[i + 1]?.start ?? s.length).trimStart()).trim();

/** Splits "(a) ... (b) ...", whether the labels start new lines or run inline. Labels must appear in order. */
const splitParts = (s: string): { stem: string; parts: Segment[] } => {
  const marker = /(^|\s)(\*\*)?\(([a-h])\)(\2)?(?=\s|\*|\(|$)/g;
  const masked = maskMath(s);
  const hits: Hit[] = [];
  let m: RegExpExecArray | null;
  while ((m = marker.exec(masked))) {
    const start = m.index + m[1].length;
    // "see part (b)" is a reference, not the start of a new part
    if (m[3] !== String.fromCharCode(97 + hits.length) || /\bparts?\s*$/i.test(masked.slice(0, start))) continue;
    hits.push({ start, end: m.index + m[0].length, reopen: m[2] && !m[4] ? "**" : "" });
  }
  // a lone "(a)" in the middle of a sentence is not a sub-part
  if (hits.length === 0 || (hits.length === 1 && !startsLine(s, hits[0].start))) return { stem: s.trim(), parts: [] };
  return {
    stem: s.slice(0, hits[0].start).trim(),
    parts: hits.map((_, i) => ({ label: `(${String.fromCharCode(97 + i)})`, text: textAfter(s, hits, i) })),
  };
};

const OPTION_LETTERS = ["A", "B", "C", "D"];

/** Splits multiple-choice options A-D, written inline as "A." or "A)", or one per line. */
const splitOptions = (s: string, marks: number): { stem: string; options: Segment[] } => {
  const masked = maskMath(s);
  for (const delim of ["\\.", "\\)", ""]) {
    // a bare letter only counts at the start of a line, so "A student..." is not split mid-sentence
    const before = delim ? "(^|\\s)" : "(^|\\n)[ \\t]*";
    const find = (letter: string, from: number): Hit | null => {
      const re = new RegExp(`${before}(\\*\\*)?${letter}${delim}(\\*\\*)?(?=\\s)`, "g");
      re.lastIndex = from;
      const m = re.exec(masked);
      return m ? { start: m.index + m[1].length, end: m.index + m[0].length, reopen: m[2] && !m[3] ? "**" : "" } : null;
    };
    const firsts: Hit[] = [];
    for (let hit = find("A", 0); hit; hit = find("A", hit.end)) firsts.push(hit);
    // try the last "A" first, so a mention of "A" in the introduction is skipped
    for (const first of firsts.reverse()) {
      const hits: Hit[] = [first];
      for (const letter of OPTION_LETTERS.slice(1)) {
        const next = find(letter, hits[hits.length - 1].end);
        if (!next) break;
        hits.push(next);
      }
      if (hits.length < OPTION_LETTERS.length) continue;
      // in longer written questions, inline letters are usually compound or point names
      const intro = s.slice(0, first.start);
      if (marks > 2 && !startsLine(s, first.start) && !/\b(?:which|tick|select|choose)\b/i.test(intro)) continue;
      return {
        stem: intro.trim(),
        options: hits.map((_, i) => ({ label: OPTION_LETTERS[i], text: textAfter(s, hits, i) })),
      };
    }
  }
  return { stem: s, options: [] };
};

type LPart = NPart & { options: Segment[] };
type Layout = { stem: string; options: Segment[]; parts: LPart[]; endMarks: number };

/** What the sheet prints for one question. "endMarks" is shown only when no sub-part carries its own marks. */
const layoutQuestion = (q: NQ): Layout => {
  let stem = cleanText(q.stem);
  let raw: NPart[] = q.parts;
  if (raw.length === 0) {
    const split = splitParts(stem);
    stem = split.stem;
    raw = split.parts.map((p) => ({ ...p, marks: 0 }));
  }
  let writtenTotal = 0;
  const parts: LPart[] = raw.map((p) => {
    const t = takeMarks(cleanText(p.text));
    writtenTotal = t.total || writtenTotal;
    const marks = p.marks || t.marks;
    const split = splitOptions(t.text, marks);
    return { label: p.label, text: split.stem, options: split.options, marks };
  });
  const intro = takeMarks(stem);
  const whole = q.marks || writtenTotal || intro.marks;

  if (parts.length > 1 && whole > 0) {
    const last = parts[parts.length - 1];
    const earlier = parts.slice(0, -1);
    // a tag equal to the question total is the total, not the final part's own marks
    if (last.marks === whole) last.marks = 0;
    if (last.marks === 0 && earlier.every((p) => p.marks > 0)) {
      last.marks = Math.max(0, whole - earlier.reduce((n, p) => n + p.marks, 0));
    }
  }

  const split = splitOptions(intro.text, whole);
  const hasPartMarks = parts.some((p) => p.marks > 0);
  return { stem: split.stem, options: split.options, parts, endMarks: hasPartMarks ? 0 : whole };
};

type MSRow = { part: string; guidance: string; marks: string };

/** A trailing "[1]", "(2 marks)" or "**[1 mark]**" on a marking point. */
const MS_MARKS =
  /(?:^|\s+)(\*\*)?(?:\[\s*(\d{1,2})(?:\s*marks?)?\s*\]|\(\s*(\d{1,2})(?:\s*marks?)?\s*\))\1\.?\s*$/i;
/** Edexcel-style codes (M1, A1, B1, dM1, A1ft) at the end or the start of a marking point. */
const MS_CODE_END = /\s+(\*\*)?[[(]((?:d?M|A|B)\d(?:ft)?)[\])]\1\.?\s*$/;
const MS_CODE_START = /^(?:\*\*((?:d?M|A|B)\d(?:ft)?)\s*:?\*\*\s*[:\-–—]?|((?:d?M|A|B)\d(?:ft)?)\s*[:\-–—])\s*/;

/** Turns the bank's marking points into table rows. A "(a)" prefix applies until the next prefix. */
const toMSRows = (points: string[]): MSRow[] => {
  const rows: MSRow[] = [];
  let part = "";
  for (const raw of points) {
    for (const line of cleanText(raw).split(/\n+/)) {
      let text = line.trim().replace(/^(?:[-•]|\*(?!\*))\s+/, "");
      const label = /^(\*\*)?(?:Part\s+)?\(([a-h])\)(?:\s*\((i{1,3}|iv|v)\))?(\s*:?\1)?\s*(?:[:\-–—](?=\s))?\s*/i.exec(text);
      if (label) {
        part = `(${label[2].toLowerCase()})${label[3] ? `(${label[3]})` : ""}`;
        text = (label[1] && !label[4] ? "**" : "") + text.slice(label[0].length);
      }
      let marks = "";
      const end = MS_MARKS.exec(text);
      const codeEnd = MS_CODE_END.exec(text);
      const codeStart = MS_CODE_START.exec(text);
      if (end) {
        marks = end[2] ?? end[3] ?? "";
        text = text.slice(0, end.index);
      } else if (codeEnd) {
        marks = codeEnd[2];
        text = text.slice(0, codeEnd.index);
      } else if (codeStart) {
        marks = codeStart[1] ?? codeStart[2] ?? "";
        text = text.slice(codeStart[0].length);
      }
      if (text.trim()) rows.push({ part, guidance: text.trim(), marks });
    }
  }
  return rows;
};

/* ---------- Exam papers: AI tutor helpers ---------- */

type TutorMsg = { role: "user" | "assistant"; content: string; hidden?: boolean };
type Tutor = { open: boolean; loading: boolean; error: string | null; msgs: TutorMsg[]; draft: string };
const EMPTY_TUTOR: Tutor = { open: false, loading: false, error: null, msgs: [], draft: "" };

/** The hidden first message: the full question, model answer and mark scheme. */
const buildExplainPrompt = (q: NQ, n: number, year: Year): string => {
  const question = [
    cleanText(q.stem),
    ...q.parts.map((p) => `${p.label} ${cleanText(p.text)}${p.marks ? ` [${p.marks} marks]` : ""}`),
  ]
    .filter(Boolean)
    .join("\n");
  return [
    `[Context: ${year === 12 ? "Year 12 (AS) student, keep to AS content." : "Year 13 student, full A-Level content allowed."}]`,
    `A student is reviewing exam Question ${n} (${q.marks} marks${q.topic ? `, topic ${q.topic}` : ""}) and wants it explained. Do NOT mark any answer. Walk through the solution step by step in clear English, explain why each mark in the mark scheme is awarded, and warn about the common exam traps students fall into on this question. Use LaTeX for any maths or chemical equations.`,
    `QUESTION:\n${question || "(question text unavailable)"}`,
    `MODEL ANSWER:\n${q.model || "(none supplied)"}`,
    `MARK SCHEME:\n${q.ms.join("\n") || "(none supplied)"}`,
  ].join("\n\n");
};

/** Turns a structured API reply into one Markdown string for the tutor drawer. */
const tutorText = (d: ReplyData): string => {
  const traps = Array.isArray(d.examinerTraps) ? d.examinerTraps : [];
  const text = [
    d.explanation,
    d.working ? `**Step-by-step working**\n\n${d.working}` : "",
    traps.length ? `**Examiner traps**\n\n${traps.map((t) => `- ${t}`).join("\n")}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
  return text || d.summary || "No explanation was returned. Please try again.";
};


/* ---------- Home dashboard ---------- */

const SUBJECT_THEME: Record<Subject, { ring: string; soft: string; text: string; btn: string; glyph: string }> = {
  "aqa-biology": { ring: "#10B981", soft: "bg-emerald-500/15", text: "text-emerald-500", btn: "bg-emerald-700 shadow-[0_4px_0_0_#064E3B] hover:bg-emerald-600", glyph: "B" },
  "aqa-chemistry": { ring: "#F59E0B", soft: "bg-amber-500/15", text: "text-amber-500", btn: "bg-amber-700 shadow-[0_4px_0_0_#78350F] hover:bg-amber-600", glyph: "Ch" },
  "edexcel-maths": { ring: "#0EA5E9", soft: "bg-sky-500/15", text: "text-sky-500", btn: "bg-sky-700 shadow-[0_4px_0_0_#0C4A6E] hover:bg-sky-600", glyph: "∑" },
};

const Ring = ({ pct, color, size = 76, children }: { pct: number; color: string; size?: number; children?: ReactNode }) => {
  const r = (size - 10) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--m-track)" strokeWidth="8" />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth="8" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - Math.max(0, Math.min(100, pct)) / 100)} style={{ transition: "stroke-dashoffset .8s ease-out" }} />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">{children}</div>
    </div>
  );
};

const FlameIcon = ({ size = 20 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
    <path d="M12.5 2.5c.4 3-1.2 4.5-2.7 6.2C8.4 10.3 7.5 11.8 7.5 13.8c0 2.7 2.1 5 4.8 5s4.9-2.1 4.9-5c0-2.2-1.1-3.6-2.1-4.9-.3 1-.9 1.6-1.7 1.9.6-2.6.1-5.7-.9-8.3z" />
  </svg>
);

const TILE_STYLE = {
  paper: "bg-violet-600 shadow-[0_5px_0_0_#4C1D95] hover:bg-violet-500",
  blitz: "bg-rose-600 shadow-[0_5px_0_0_#881337] hover:bg-rose-500",
  cards: "bg-teal-700 shadow-[0_5px_0_0_#134E4A] hover:bg-teal-600",
  chess: "bg-slate-600 shadow-[0_5px_0_0_#1E293B] hover:bg-slate-500",
  lab: "bg-fuchsia-700 shadow-[0_5px_0_0_#701A75] hover:bg-fuchsia-600",
} as const;

function Dashboard({
  name, greeting, subject, year, stats, streak, papersDone, lastChat, onSubject, onPractise, onOpenChat, onGo,
}: {
  name: string;
  greeting: string;
  subject: Subject;
  year: Year;
  stats: { id: Subject; label: string; n: number; avg: number; grade: string }[];
  streak: number;
  papersDone: number;
  lastChat: SavedChat | null;
  onSubject: (s: Subject) => void;
  onPractise: (s: Subject) => void;
  onOpenChat: (c: SavedChat) => void;
  onGo: (v: View) => void;
}) {
  const withData = stats.filter((s) => s.n > 0);
  const overall = withData.length ? withData.reduce((a, b) => a + b.avg, 0) / withData.length : null;
  const best = withData.length ? withData.reduce((a, b) => (b.avg > a.avg ? b : a)) : null;
  const tiles: { v: View; label: string; hint: string; style: string; icon: ReactNode }[] = [
    { v: "exam", label: "Practice papers", hint: "Mark-scheme marked", style: TILE_STYLE.paper, icon: <PaperIcon size={26} /> },
    { v: "blitz", label: "Speed Blitz", hint: "60 second recall", style: TILE_STYLE.blitz, icon: <span className="text-2xl leading-none">⚡</span> },
    { v: "flashcards", label: "Flashcards", hint: "Build your decks", style: TILE_STYLE.cards, icon: <CardsIcon size={26} /> },
    { v: "chess", label: "Revision Chess", hint: "Win moves with recall", style: TILE_STYLE.chess, icon: <ChessIcon size={26} /> },
    { v: "practicals", label: "Required practicals", hint: "Methods and marks", style: TILE_STYLE.lab, icon: <FlaskIcon size={26} /> },
  ];
  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-[color:var(--m-muted)]">{year === 12 ? "Year 12 · AS" : "Year 13 · A-Level"}</p>
          <h1 className="mt-1 text-4xl font-bold leading-tight text-[color:var(--m-heading)]">
            {greeting}{name ? `, ${name}` : ""}
          </h1>
        </div>
        <div className="flex items-center gap-2.5">
          <div className={`flex items-center gap-2 rounded-2xl border px-3.5 py-2 ${streak > 0 ? "border-orange-400/40 bg-orange-500/10 text-orange-500" : "border-[color:var(--m-border)] bg-[color:var(--m-surface)] text-[color:var(--m-faint)]"}`}>
            <FlameIcon size={22} />
            <div className="leading-none">
              <div className="font-display text-xl font-bold tabular-nums">{streak}</div>
              <div className="mt-0.5 text-[11px] font-medium">day streak</div>
            </div>
          </div>
          <div className="flex items-center gap-2 rounded-2xl border border-[color:var(--m-border)] bg-[color:var(--m-surface)] px-3.5 py-2 text-[color:var(--m-accent-text)]">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><circle cx="12" cy="12" r="9" /><path d="M8 12.5l3 3 5-6" /></svg>
            <div className="leading-none">
              <div className="font-display text-xl font-bold tabular-nums">{papersDone}</div>
              <div className="mt-0.5 text-[11px] font-medium">papers done</div>
            </div>
          </div>
        </div>
      </header>

      {/* Continue card: either pick up the last chat or start something new */}
      <section className="relative overflow-hidden rounded-3xl border border-[color:var(--m-border)] bg-[color:var(--m-surface)] p-6 shadow-[0_6px_0_0_var(--m-border)] sm:p-7">
        <div aria-hidden className="graph-paper pointer-events-none absolute inset-0 opacity-70 [mask-image:linear-gradient(to_left,black,transparent_70%)]" />
        <div className="relative flex flex-wrap items-center justify-between gap-5">
          <div className="min-w-0 max-w-md">
            <p className="text-sm font-semibold text-[color:var(--m-accent-text)]">{lastChat ? "Pick up where you left off" : "Start your first session"}</p>
            <h2 className="mt-1 line-clamp-2 text-2xl font-bold leading-snug text-[color:var(--m-heading)]">{lastChat ? lastChat.title : "Ask anything, get it marked"}</h2>
            <p className="mt-1.5 text-[15px] leading-relaxed text-[color:var(--m-muted)]">
              {lastChat ? `${SUBJECTS.find((x) => x.id === lastChat.subject)?.label} · ${new Date(lastChat.updatedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}` : "Type a question, paste an exam question, or send a photo of your working. You get the mark scheme, not just an answer."}
            </p>
          </div>
          {lastChat ? (
            <button onClick={() => onOpenChat(lastChat)} className="btn-chunk">Continue</button>
          ) : (
            <button onClick={() => document.querySelector<HTMLTextAreaElement>("textarea")?.focus()} className="btn-chunk">Ask a question</button>
          )}
        </div>
      </section>

      <section aria-labelledby="subj-h">
        <div className="mb-3 flex items-baseline justify-between">
          <h2 id="subj-h" className="text-xl font-bold text-[color:var(--m-heading)]">Your subjects</h2>
          {overall !== null && best && <p className="text-sm text-[color:var(--m-muted)]">Best so far: <span className="font-semibold text-[color:var(--m-text)]">{best.label} {best.grade}</span></p>}
        </div>
        <div className="grid gap-3 min-[560px]:grid-cols-3">
          {stats.map((st) => {
            const th = SUBJECT_THEME[st.id];
            const card = SUBJECT_CARDS.find((c) => c.id === st.id)!;
            const on = subject === st.id;
            return (
              <div key={st.id} className={`flex flex-col rounded-2xl border-2 bg-[color:var(--m-surface)] p-4 transition ${on ? "shadow-[0_5px_0_0_var(--m-border)]" : "border-[color:var(--m-border)]"}`} style={on ? { borderColor: th.ring } : undefined}>
                <button onClick={() => onSubject(st.id)} aria-pressed={on} className="flex items-center gap-4 text-left">
                  <Ring pct={st.n ? st.avg : 0} color={th.ring}>
                    {st.n ? <span className="font-display text-base font-bold tabular-nums text-[color:var(--m-heading)]">{Math.round(st.avg)}%</span> : <span className={`font-display text-xl font-bold ${th.text}`}>{th.glyph}</span>}
                  </Ring>
                  <div className="min-w-0">
                    <div className="font-display text-lg font-bold leading-tight text-[color:var(--m-heading)]">{card.name}</div>
                    <div className="text-xs text-[color:var(--m-muted)]">{card.code}</div>
                    <div className="mt-1.5 text-xs font-medium text-[color:var(--m-muted)]">{st.n ? `${st.n} paper${st.n === 1 ? "" : "s"} · predicted ${st.grade}` : "No papers yet"}</div>
                  </div>
                </button>
                <button onClick={() => onPractise(st.id)} className={`mt-4 w-full rounded-xl px-3 py-2.5 text-sm font-bold text-white transition active:translate-y-[3px] active:shadow-none ${th.btn}`}>
                  {st.n ? "Practise again" : "Start a paper"}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="prac-h">
        <h2 id="prac-h" className="mb-3 text-xl font-bold text-[color:var(--m-heading)]">Practise</h2>
        <div className="grid grid-cols-2 gap-3 min-[560px]:grid-cols-3 lg:grid-cols-5">
          {tiles.map((t) => (
            <button key={t.v} onClick={() => onGo(t.v)} className={`group flex flex-col items-start gap-3 rounded-2xl p-4 text-left text-white transition active:translate-y-[4px] active:shadow-none ${t.style}`}>
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/20">{t.icon}</span>
              <span>
                <span className="block font-display text-[15px] font-bold leading-tight">{t.label}</span>
                <span className="mt-0.5 block text-xs text-white">{t.hint}</span>
              </span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

/* ---------- Shared UI ---------- */

/** Top-left brand: logo image, hairline divider, two-tone "Mobic AI". Lives inside a `group` button. */
const Brand = ({ theme }: { theme: Theme }) => (
  <>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src="/logo.png" alt="" className="h-7 w-auto border-0 bg-transparent object-contain" />
    <span aria-hidden className={`h-5 w-px shrink-0 ${theme === "dark" ? "bg-white/15" : "bg-gray-300"}`} />
    <span className="font-display text-[19px] font-semibold tracking-tight underline-offset-4 group-hover:underline">
      Mobic <span className="text-[color:var(--m-accent-text)]">AI</span>
    </span>
  </>
);

const Bar = ({ pct }: { pct: number }) => (
  <div className="h-[3px] w-full rounded-full bg-[color:var(--m-track)]">
    <div className="h-full rounded-full bg-ok" style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
  </div>
);

const GradePill = ({ grade, className = "" }: { grade: string; className?: string }) => (
  <span
    className={`m-grade inline-flex shrink-0 items-center justify-center rounded-full border px-2 py-0.5 text-[11px] font-semibold leading-none ${
      GRADE_STYLE[grade] ?? GRADE_STYLE.U
    } ${className}`}
  >
    {grade}
  </span>
);

const Label = ({ children }: { children: ReactNode }) => (
  <div className="mb-2 text-[13px] font-semibold text-[color:var(--m-muted)]">{children}</div>
);

const Heading = ({ children }: { children?: ReactNode }) => (
  <h4 className="!mb-3 !mt-8 !text-[20px] font-semibold leading-snug !text-[color:var(--m-heading)] first:!mt-0">{children}</h4>
);
const mdComponents: Components = {
  h1: ({ children }) => <Heading>{children}</Heading>,
  h2: ({ children }) => <Heading>{children}</Heading>,
  h3: ({ children }) => <Heading>{children}</Heading>,
  h4: ({ children }) => <Heading>{children}</Heading>,
  p: ({ children }) => <p className="!mb-0 !mt-5 font-normal first:!mt-0 [h4+&]:!mt-0">{children}</p>,
  ul: ({ children }) => <ul className="!mb-0 !mt-5 space-y-5 font-normal first:!mt-0 [h4+&]:!mt-0">{children}</ul>,
  ol: ({ children }) => <ol className="!mb-0 !mt-5 space-y-5 font-normal first:!mt-0 [h4+&]:!mt-0">{children}</ol>,
  li: ({ children }) => <li className="!mb-0 font-normal [&:not(:first-child)]:!mt-5">{children}</li>,
};

const Md = ({ children, className = "" }: { children: string; className?: string }) => (
  <div className={`md space-y-5 font-normal !text-[17px] !leading-[1.8] !text-[color:var(--m-text)] ${className}`}>
    <ReactMarkdown
      remarkPlugins={[remarkMath]}
      rehypePlugins={[[rehypeKatex, katexOpts]]}
      components={mdComponents}
    >
      {fixTex(children)}
    </ReactMarkdown>
  </div>
);

/** Exam-sheet Markdown: always dark sans-serif ink on white, whatever the app theme. */
const paperComponents: Components = {
  h1: ({ children }) => <h4 className="!mb-1 !mt-3 font-bold">{children}</h4>,
  h2: ({ children }) => <h4 className="!mb-1 !mt-3 font-bold">{children}</h4>,
  h3: ({ children }) => <h4 className="!mb-1 !mt-3 font-bold">{children}</h4>,
  h4: ({ children }) => <h4 className="!mb-1 !mt-3 font-bold">{children}</h4>,
  p: ({ children }) => <p className="!mb-0 !mt-2 whitespace-pre-line first:!mt-0">{children}</p>,
  ul: ({ children }) => <ul className="!mb-0 !mt-2 list-disc space-y-1 pl-5 first:!mt-0">{children}</ul>,
  ol: ({ children }) => <ol className="!mb-0 !mt-2 list-decimal space-y-1 pl-5 first:!mt-0">{children}</ol>,
  li: ({ children }) => <li className="!mb-0">{children}</li>,
};

const PaperMd = ({
  children,
  className = "",
  size = "!text-[15.25px]",
  leading = "!leading-[1.55]",
}: {
  children: string;
  className?: string;
  size?: string;
  leading?: string;
}) => (
  <div className={`md font-sans !font-normal !text-neutral-950 ${leading} ${size} ${className}`}>
    <ReactMarkdown
      remarkPlugins={[remarkMath]}
      rehypePlugins={[[rehypeKatex, katexOpts]]}
      components={paperComponents}
    >
      {fixTex(children)}
    </ReactMarkdown>
  </div>
);

/** Multiple-choice options, one per row, with bold letters. */
const Options = ({ options, className = "" }: { options: Segment[]; className?: string }) => (
  <>
    {options.map((o) => (
      <div key={o.label} className={`mt-2 flex items-start leading-relaxed ${className}`}>
        <span className="w-7 shrink-0 font-sans text-[15.25px] font-bold leading-relaxed text-neutral-950">{o.label}</span>
        <PaperMd className="min-w-0 flex-1" leading="!leading-relaxed">
          {o.text}
        </PaperMd>
      </div>
    ))}
  </>
);

/** Model answers get the same part-by-part line breaks as the question. */
const ModelAnswer = ({ text }: { text: string }) => {
  const { stem, parts } = splitParts(fixTex(text));
  return (
    <div className="space-y-2">
      {stem && <PaperMd leading="!leading-relaxed">{stem}</PaperMd>}
      {parts.map((p) => (
        <div key={p.label} className="flex items-start">
          <span className="w-7 shrink-0 font-sans text-[15.25px] leading-relaxed text-neutral-950">{p.label}</span>
          <PaperMd className="min-w-0 flex-1" leading="!leading-relaxed">
            {p.text}
          </PaperMd>
        </div>
      ))}
    </div>
  );
};

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="border-t border-[color:var(--m-divider)] pt-6">
    <div className="mb-3 text-[13px] font-semibold text-[color:var(--m-muted)]">{title}</div>
    {children}
  </div>
);

function Reply({ m, busy, onStep }: { m: UIMsg; busy: boolean; onStep: (s: string) => void }) {
  const d = m.data;
  if (!d) return null;
  // Defensive: chats saved by older versions may be missing some arrays.
  const markScheme = d.markScheme ?? [];
  const traps = d.examinerTraps ?? [];
  const nextSteps = d.nextSteps ?? [];
  const off = d.specTag === "OFF_TOPIC";
  const showTag = !!d.specTag && !off && d.specTag !== "General";
  const pct = d.score !== null && d.score !== undefined && d.maxMarks ? Math.round((d.score / d.maxMarks) * 100) : null;
  const exFirst = markScheme.length === 0;

  const explanation = d.explanation && <Md>{d.explanation}</Md>;

  return (
    <div className="w-full max-w-3xl space-y-6">
      {showTag && (
        <span className="inline-block max-w-full truncate rounded-full border border-[color:var(--m-border)] px-3 py-1 text-xs text-[color:var(--m-muted)]">
          {d.specTag}
        </span>
      )}
      {pct !== null && (
        <div className="space-y-3">
          <div className="flex items-center gap-4">
            <span className="flex h-16 w-16 shrink-0 -rotate-6 items-center justify-center rounded-full border-[3px] border-mark font-display text-xl font-bold tabular-nums text-mark">{d.score}/{d.maxMarks}</span>
            <div>
              <div className="font-display text-lg font-semibold text-[color:var(--m-heading)]">{pct}% of the marks</div>
              <div className="text-sm text-[color:var(--m-muted)]">Marked against the mark scheme</div>
            </div>
          </div>
          <Bar pct={pct} />
          {d.summary && <Md>{d.summary}</Md>}
        </div>
      )}
      {markScheme.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-[color:var(--m-border)] bg-[color:var(--m-surface)]">
          <div className="flex items-center justify-between border-b border-[color:var(--m-divider)] px-5 py-3">
            <span className="font-display text-[15px] font-semibold text-[color:var(--m-heading)]">Mark scheme</span>
            <span className="rounded-full bg-mark/15 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-[color:var(--m-error-text)]">{markScheme.length} marking points</span>
          </div>
          <ul className="divide-y divide-[color:var(--m-divider)]">
            {markScheme.map((p, i) => (
              <li key={i} className="flex items-start gap-3 px-5 py-3">
                <svg aria-hidden className="mt-1 h-4 w-4 shrink-0 text-mark" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M4 13l5 5L20 6" /></svg>
                <Md className="min-w-0 flex-1">{p}</Md>
              </li>
            ))}
          </ul>
        </div>
      )}
      {exFirst && explanation}
      {d.working && (
        <Section title={exFirst && !off ? "Worked example" : "Working"}>
          <Md>{d.working}</Md>
        </Section>
      )}
      {traps.length > 0 && (
        <Section title="Examiner traps">
          <ul className="space-y-5">
            {traps.map((t, i) => (
              <li key={i} className="flex gap-3">
                <span className="mt-[15px] h-px w-2 shrink-0 bg-[color:var(--m-faint)]" />
                <Md className="min-w-0 flex-1">{t}</Md>
              </li>
            ))}
          </ul>
        </Section>
      )}
      {!exFirst && explanation && <div className="border-t border-[color:var(--m-divider)] pt-6">{explanation}</div>}
      {nextSteps.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {nextSteps.map((s, i) => (
            <button
              key={i}
              disabled={busy}
              onClick={() => onStep(s)}
              className="rounded-full border border-[color:var(--m-border)] px-3.5 py-2 text-left text-[13px] leading-snug text-[color:var(--m-muted)] transition hover:border-primary-light/50 hover:text-[color:var(--m-text)] disabled:opacity-40"
            >
              {s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const Pill = ({ on, onClick, children, className = "" }: { on: boolean; onClick: () => void; children: ReactNode; className?: string }) => (
  <button
    onClick={onClick}
    aria-pressed={on}
    className={`rounded-full border px-3.5 py-1.5 text-[13px] font-medium transition ${
      on ? "border-primary-light/60 bg-primary/20 text-[color:var(--m-heading)]" : "border-[color:var(--m-border)] text-[color:var(--m-muted)] hover:border-[color:var(--m-border-strong)] hover:text-[color:var(--m-text)]"
    } ${className}`}
  >
    {children}
  </button>
);

const TopicCard = ({ on, onClick, num, name, wide = false }: { on: boolean; onClick: () => void; num: string; name: string; wide?: boolean }) => (
  <button
    onClick={onClick}
    aria-pressed={on}
    className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition ${wide ? "sm:col-span-2" : ""} ${
      on ? "border-primary-light bg-primary/15 ring-1 ring-primary-light" : "border-[color:var(--m-border)] bg-[color:var(--m-surface)] hover:border-primary-light/60"
    }`}
  >
    <span className={`flex h-8 min-w-8 shrink-0 items-center justify-center rounded-lg px-1.5 font-display text-[13px] font-bold tabular-nums ${on ? "bg-primary text-white" : "bg-[color:var(--m-box)] text-[color:var(--m-accent-text)]"}`}>{num}</span>
    <span className={`text-[14px] leading-snug ${on ? "font-semibold text-[color:var(--m-heading)]" : "text-[color:var(--m-text)]"}`}>{name}</span>
  </button>
);

const SettingsIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
    <circle cx="12" cy="12" r="6.5" />
    <circle cx="12" cy="12" r="2.2" />
    <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1" />
  </svg>
);

const PaperIcon = ({ size = 14 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0">
    <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
    <path d="M14 3v5h5M9 13h6M9 17h6" />
  </svg>
);

const ChatIcon = ({ size = 14 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0">
    <path d="M21 12a8 8 0 0 1-11.7 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" />
  </svg>
);

/** A chess pawn: round head, collar, tapered body and base. */
const ChessIcon = ({ size = 14 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0">
    <circle cx="12" cy="6.5" r="3" />
    <path d="M9 11.5h6" />
    <path d="M10 11.5c0 3-1.5 4.5-3 6.5h10c-1.5-2-3-3.5-3-6.5" />
    <path d="M5.5 21h13" />
  </svg>
);

/** Two stacked cards. */
const CardsIcon = ({ size = 14 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0">
    <rect x="3" y="8" width="14" height="12" rx="2" />
    <path d="M7 4h12a2 2 0 0 1 2 2v10" />
  </svg>
);

/** A conical flask. */
const FlaskIcon = ({ size = 14 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0">
    <path d="M9 3h6M10 3v6l-5.5 9.5A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.5-2.5L14 9V3" />
    <path d="M7.5 15h9" />
  </svg>
);

/** Big navigation button used at the top of the sidebar. */
const NavItem = ({
  active,
  onClick,
  icon,
  children,
  accent = false,
}: {
  active: boolean;
  onClick: () => void;
  icon: ReactNode;
  children: ReactNode;
  accent?: boolean;
}) => (
  <button
    onClick={onClick}
    aria-current={active ? "page" : undefined}
    className={`flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-left text-[14px] transition ${
      active
        ? "bg-primary/15 font-semibold text-[color:var(--m-accent-text)] ring-1 ring-primary/30"
        : "font-medium text-[color:var(--m-muted)] hover:bg-primary/10 hover:text-[color:var(--m-text)]"
    }`}
  >
    <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${active ? "bg-primary text-white" : "bg-[color:var(--m-box)] text-[color:var(--m-accent-text)]"}`}>{icon}</span>
    {children}
  </button>
);

function ContactRow({ label, value, href, external }: Contact) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(t);
  }, [copied]);
  return (
    <div className="flex items-center gap-3 rounded-xl border border-[color:var(--m-border)] bg-[color:var(--m-surface)] px-3 py-2.5">
      <div className="min-w-0 flex-1">
        <div className="text-[11px] uppercase tracking-wider text-[color:var(--m-faint)]">{label}</div>
        <a
          href={href}
          target={external ? "_blank" : undefined}
          rel={external ? "noopener noreferrer" : undefined}
          className={`block break-all text-sm underline-offset-4 hover:underline ${
            external ? "text-[color:var(--m-accent-text)]" : "text-[color:var(--m-text)]"
          }`}
        >
          {value}
        </a>
      </div>
      <button
        onClick={async () => setCopied(await copyText(external ? href : value))}
        aria-label={`Copy ${label.toLowerCase()}`}
        className="flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-[color:var(--m-border)] bg-[color:var(--m-canvas)] px-2.5 py-1.5 text-xs text-[color:var(--m-muted)] transition hover:border-[color:var(--m-border-strong)] hover:text-[color:var(--m-text)]"
      >
        {copied && (
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="m5 12 5 5 9-10" />
          </svg>
        )}
        <span aria-live="polite">{copied ? "Copied!" : "Copy"}</span>
      </button>
    </div>
  );
}

function SettingsModal({ theme, onTheme, onClose }: { theme: Theme; onTheme: (t: Theme) => void; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      before?.focus();
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 print:hidden"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
        className="flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[color:var(--m-border)] bg-[color:var(--m-canvas)] shadow-2xl"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-[color:var(--m-divider)] px-5 py-3.5">
          <h2 id="settings-title" className="text-base font-semibold text-[color:var(--m-heading)]">
            Settings
          </h2>
          <button
            ref={closeRef}
            onClick={onClose}
            aria-label="Close settings"
            className="cursor-pointer rounded-lg p-1.5 text-[color:var(--m-muted)] transition hover:bg-[color:var(--m-surface)] hover:text-[color:var(--m-text)]"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>

        <div className="space-y-6 overflow-y-auto px-5 py-5">
          <section>
            <Label>Appearance</Label>
            <div role="group" aria-label="Colour theme" className="grid grid-cols-2 gap-1 rounded-xl bg-[color:var(--m-surface)] p-1">
              {(["dark", "light"] as Theme[]).map((t) => (
                <button
                  key={t}
                  aria-pressed={theme === t}
                  onClick={() => onTheme(t)}
                  className={`cursor-pointer rounded-lg border px-3 py-2 text-sm transition ${
                    theme === t
                      ? "border-[color:var(--m-border)] bg-[color:var(--m-canvas)] font-medium text-[color:var(--m-text)] shadow-sm"
                      : "border-transparent text-[color:var(--m-muted)] hover:text-[color:var(--m-text)]"
                  }`}
                >
                  {t === "dark" ? "Dark mode" : "Light mode"}
                </button>
              ))}
            </div>
          </section>

          <section>
            <Label>About Mobic AI</Label>
            <p className="text-sm leading-relaxed text-[color:var(--m-muted)]">
              Mobic AI is an AI-powered UK A-Level revision assistant built specifically for{" "}
              <strong className="font-semibold text-[color:var(--m-text)]">AQA Biology (7402)</strong>,{" "}
              <strong className="font-semibold text-[color:var(--m-text)]">AQA Chemistry (7405)</strong> and{" "}
              <strong className="font-semibold text-[color:var(--m-text)]">Edexcel Mathematics (9MA0)</strong>. It offers step-by-step concept
              breakdowns, specification-aligned mark schemes, worked examples and photo marking of handwritten work.
            </p>
          </section>

          <section>
            <Label>Built by &amp; contact</Label>
            <p className="mb-3 text-sm leading-relaxed text-[color:var(--m-muted)]">
              Built by <strong className="font-semibold text-[color:var(--m-text)]">Omar Hawamda</strong>, a 17-year-old UK sixth-form student
              studying A-Level Biology, Chemistry, and Mathematics.
            </p>
            <div className="space-y-2">
              {CONTACTS.map((c) => (
                <ContactRow key={c.label} {...c} />
              ))}
            </div>
          </section>

          <section>
            <Label>Disclaimer</Label>
            <p className="rounded-xl border border-[color:var(--m-border)] bg-[color:var(--m-box)] px-3 py-2.5 text-xs leading-relaxed text-[color:var(--m-muted)]">
              Mobic AI is an independent student-built revision aid and is not affiliated with, endorsed by, or officially connected to AQA,
              Pearson Edexcel, or Ofqual. AI-generated explanations and mark estimates may occasionally contain errors—always verify key
              points against official exam board specifications and mark schemes.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}

type HistoryFilter = "all" | Subject;

/** Dated list of every saved practice paper, filterable by subject, with per-entry delete. */
function HistoryModal({
  records,
  initial,
  onDelete,
  onClose,
}: {
  records: PaperRecord[];
  initial: HistoryFilter;
  onDelete: (id: string) => void;
  onClose: () => void;
}) {
  const [filter, setFilter] = useState<HistoryFilter>(initial);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      before?.focus();
    };
  }, []);

  const shown = useMemo(
    () =>
      records
        .filter((r) => filter === "all" || r.subject === filter)
        .sort((a, b) => b.dateISO.localeCompare(a.dateISO)),
    [records, filter],
  );
  const filters: { id: HistoryFilter; label: string }[] = [{ id: "all", label: "All" }, ...SUBJECTS];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 print:hidden"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="history-title"
        className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[color:var(--m-border)] bg-[color:var(--m-canvas)] shadow-2xl"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-[color:var(--m-divider)] px-5 py-3.5">
          <h2 id="history-title" className="text-base font-semibold text-[color:var(--m-heading)]">
            Paper history
          </h2>
          <button
            ref={closeRef}
            onClick={onClose}
            aria-label="Close paper history"
            className="cursor-pointer rounded-lg p-1.5 text-[color:var(--m-muted)] transition hover:bg-[color:var(--m-surface)] hover:text-[color:var(--m-text)]"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>

        <div className="flex shrink-0 flex-wrap gap-2 border-b border-[color:var(--m-divider)] px-5 py-3">
          {filters.map((f) => (
            <Pill key={f.id} on={filter === f.id} onClick={() => setFilter(f.id)}>
              {f.label}
            </Pill>
          ))}
        </div>

        <div className="overflow-y-auto px-5 py-4">
          {shown.length === 0 ? (
            <p className="py-8 text-center text-sm text-[color:var(--m-faint)]">
              No papers saved yet. Mark a practice paper and choose Save Score to Tracker.
            </p>
          ) : (
            <ul className="space-y-2">
              {shown.map((r) => (
                <li
                  key={r.id}
                  className="flex items-center gap-3 rounded-xl border border-[color:var(--m-border)] bg-[color:var(--m-surface)] px-3 py-2.5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm text-[color:var(--m-text)]">
                      {SUBJECTS.find((s) => s.id === r.subject)?.label} · {r.topic}
                    </div>
                    <div className="truncate text-[11px] text-[color:var(--m-faint)]">
                      {new Date(r.dateISO).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}{" "}
                      · {r.year === 12 ? "Year 12 (AS)" : "Year 13"}
                    </div>
                  </div>
                  <div className="shrink-0 text-right text-sm text-[color:var(--m-text)]">
                    <div className="font-medium">
                      {r.score} / {r.totalMarks}
                    </div>
                    <div className="text-[11px] text-[color:var(--m-muted)]">{r.percentage.toFixed(1)}%</div>
                  </div>
                  <GradePill grade={r.grade} className="w-9" />
                  <button
                    onClick={() => onDelete(r.id)}
                    aria-label="Delete this saved paper"
                    className="shrink-0 cursor-pointer rounded-lg p-1.5 text-[color:var(--m-faint)] transition hover:bg-[color:var(--m-box)] hover:text-[color:var(--m-text)]"
                  >
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
                      <path d="M6 6l12 12M18 6 6 18" />
                    </svg>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

/* ---------- Exam Papers view ---------- */

const sheetBtn =
  "rounded border border-neutral-300 bg-white px-3 py-1 font-sans text-[13px] text-neutral-700 transition hover:bg-neutral-100 print:hidden";
const explainBtn =
  "rounded border border-primary/40 bg-primary/10 px-3 py-1 font-sans text-[13px] font-medium text-[#1D4ED8] transition hover:bg-primary/20 print:hidden";

const markLabel = (n: number) => `[${n} mark${n === 1 ? "" : "s"}]`;

/** Right-aligned mark allocation at the end of a single-part or multiple-choice question. */
const Marks = ({ n }: { n: number }) =>
  n > 0 ? (
    <div className="mt-1 text-right">
      <span className="whitespace-nowrap font-sans text-[15.25px] font-bold text-neutral-950">{markLabel(n)}</span>
    </div>
  ) : null;

const msCell = "border border-neutral-400 px-2 py-1.5 align-top";

/** Examiner-style table: Part | Marking Guidance | Marks. */
function MarkSchemeTable({ number, q }: { number: number; q: NQ }) {
  const rows = toMSRows(q.ms);
  if (rows.length === 0) {
    return <p className="mt-3 font-sans text-[13.5px] italic text-neutral-600">No mark scheme available.</p>;
  }
  const { parts } = layoutQuestion(q);
  const wholeLabel =
    parts.length === 0
      ? `Q${number}`
      : parts.length === 1
        ? parts[0].label
        : `${parts[0].label}–${parts[parts.length - 1].label}`;
  // Consecutive rows for the same part share one "Part" cell.
  const groups: MSRow[][] = [];
  for (const row of rows) {
    const last = groups[groups.length - 1];
    if (last && last[0].part === row.part) last.push(row);
    else groups.push([row]);
  }
  return (
    <table className="mt-3 w-full table-fixed border-collapse border border-neutral-400 font-sans text-[13.5px] text-neutral-950">
      <caption className="sr-only">Mark scheme for question {number}</caption>
      <thead>
        <tr className="bg-neutral-100">
          <th scope="col" className={`${msCell} w-12 text-left font-bold sm:w-16`}>
            Part
          </th>
          <th scope="col" className={`${msCell} text-left font-bold`}>
            Marking Guidance
          </th>
          <th scope="col" className={`${msCell} w-14 text-center font-bold sm:w-16`}>
            Marks
          </th>
        </tr>
      </thead>
      <tbody>
        {groups.map((group, g) => {
          const part = group[0].part;
          // If no row states its own marks, show the total for that part (or the question) once.
          const untagged = group.every((r) => !r.marks);
          const groupTotal = part
            ? (parts.find((p) => p.label.toLowerCase() === part)?.marks ?? 0)
            : groups.length === 1
              ? q.marks
              : 0;
          return group.map((row, r) => (
            <tr key={`${g}-${r}`}>
              {r === 0 && (
                <td rowSpan={group.length} className={`${msCell} break-words`}>
                  {part || (groups.length === 1 ? wholeLabel : "—")}
                </td>
              )}
              <td className={msCell}>
                <PaperMd size="!text-[13.5px]" className="min-w-0 overflow-x-auto break-words">
                  {row.guidance}
                </PaperMd>
              </td>
              {untagged ? (
                r === 0 && (
                  <td rowSpan={group.length} className={`${msCell} text-center font-bold`}>
                    {groupTotal || "—"}
                  </td>
                )
              ) : (
                <td className={`${msCell} text-center font-bold`}>{row.marks}</td>
              )}
            </tr>
          ));
        })}
      </tbody>
    </table>
  );
}

/** Inline AI tutor shown directly under an exam question. */
function TutorDrawer({
  n,
  t,
  onDraft,
  onAsk,
  onRetry,
  onClose,
}: {
  n: number;
  t: Tutor;
  onDraft: (v: string) => void;
  onAsk: () => void;
  onRetry: () => void;
  onClose: () => void;
}) {
  const visible = t.msgs.filter((m) => !m.hidden);
  return (
    <div className="rounded border border-primary/30 bg-neutral-50 px-4 py-3 print:hidden">
      <div className="mb-2 flex items-center justify-between">
        <div className="font-sans text-[11px] font-semibold uppercase tracking-wider text-[#1D4ED8]">AI tutor · Q{n}</div>
        <button onClick={onClose} aria-label={`Close tutor for question ${n}`} className="font-sans text-[12px] text-neutral-600 hover:text-neutral-950">
          Close
        </button>
      </div>

      <div className="space-y-3">
        {visible.map((m, i) =>
          m.role === "user" ? (
            <div key={i} className="flex justify-end">
              <div className="max-w-[90%] rounded-lg bg-white px-3 py-1.5 font-sans text-[14px] text-neutral-950 ring-1 ring-neutral-300">{m.content}</div>
            </div>
          ) : (
            <PaperMd key={i} leading="!leading-relaxed">
              {m.content}
            </PaperMd>
          ),
        )}
        {t.loading && (
          <div role="status" className="flex items-center gap-2 font-sans text-[13px] text-neutral-600">
            <span className="flex gap-1" aria-hidden>
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-neutral-500 [animation-delay:-0.3s]" />
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-neutral-500 [animation-delay:-0.15s]" />
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-neutral-500" />
            </span>
            Thinking...
          </div>
        )}
        {t.error && (
          <div role="alert" className="flex flex-wrap items-center gap-3 rounded border border-red-300 bg-red-50 px-3 py-2 font-sans text-[13px] text-red-800">
            <span className="min-w-0 flex-1">{t.error}</span>
            <button onClick={onRetry} className={sheetBtn}>
              Try again
            </button>
          </div>
        )}
      </div>

      <div className="mt-3 flex items-center gap-2">
        <input
          value={t.draft}
          onChange={(e) => onDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) {
              e.preventDefault();
              onAsk();
            }
          }}
          disabled={t.loading}
          placeholder={`Ask a follow-up about Q${n}...`}
          aria-label={`Ask a follow-up about question ${n}`}
          className="min-w-0 flex-1 rounded border border-neutral-300 bg-white px-3 py-1.5 font-sans text-[14px] text-neutral-950 outline-none placeholder:text-neutral-500 focus:border-primary disabled:opacity-60"
        />
        <button
          onClick={onAsk}
          disabled={t.loading || !t.draft.trim()}
          className="rounded border border-primary bg-primary px-3 py-1.5 font-sans text-[13px] font-medium text-white transition hover:bg-primary-light disabled:cursor-not-allowed disabled:opacity-50"
        >
          Ask
        </button>
      </div>
    </div>
  );
}

function ExamView({
  subject,
  year,
  onSwitchToBiology,
  onSavePaper,
}: {
  subject: Subject;
  year: Year;
  onSwitchToBiology: () => void;
  onSavePaper: (r: PaperRecord) => void;
}) {
  const bank = BANKS[subject];
  const subjectName = SUBJECTS.find((s) => s.id === subject)?.label ?? "";
  const [allTopics, setAllTopics] = useState(true);
  const [sel, setSel] = useState<string[]>([]);
  const [chemPaper, setChemPaper] = useState<ChemPaper | null>(null); // AQA 7405 paper filter (Chemistry only)
  const [count, setCount] = useState(8);
  const [paper, setPaper] = useState<NQ[] | null>(null);
  const [meta, setMeta] = useState<PaperMeta | null>(null);
  const [showModel, setShowModel] = useState<Record<string, boolean>>({});
  const [showMS, setShowMS] = useState<Record<string, boolean>>({});
  const [scores, setScores] = useState<Record<string, string>>({}); // per-question self-marks, by q.key
  const [saved, setSaved] = useState(false);
  const [tutor, setTutor] = useState<Record<string, Tutor>>({}); // cached by bank question id

  const isChem = subject === "aqa-chemistry";
  const activePaper: ChemPaper | null = isChem ? chemPaper : null;

  const pool = useMemo(() => bank.map(toNQ).filter((q) => inYear(subject, year, q)), [bank, subject, year]);
  const topics = useMemo(
    () =>
      Array.from(new Set(pool.map((q) => q.topic).filter(Boolean))).sort((a, b) =>
        a.localeCompare(b, undefined, { numeric: true }),
      ),
    [pool],
  );
  // A Paper pill and a Topic pill are mutually exclusive: when a paper is active the topic filter is ignored.
  const filtered = activePaper
    ? pool.filter((q) => q.papers?.includes(activePaper))
    : allTopics
      ? pool
      : pool.filter((q) => sel.includes(q.topic));

  const patchTutor = (id: string, fn: (t: Tutor) => Tutor) =>
    setTutor((s) => ({ ...s, [id]: fn(s[id] ?? EMPTY_TUTOR) }));

  /** Sends the conversation so far to /api/chat and appends the tutor's reply. */
  const runTutor = async (q: NQ, msgs: TutorMsg[]) => {
    patchTutor(q.id, (t) => ({ ...t, msgs, loading: true, error: null }));
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: msgs.map(({ role, content }) => ({ role, content })),
          subject,
          marks: Math.min(20, q.marks),
          images: [],
        }),
      });
      if (!(res.headers.get("content-type") ?? "").includes("application/json")) {
        patchTutor(q.id, (t) => ({ ...t, loading: false, error: `The server returned HTTP ${res.status}. Please try again.` }));
        return;
      }
      const r = await res.json();
      if (!r.ok || !r.data) {
        patchTutor(q.id, (t) => ({ ...t, loading: false, error: r.error?.message ?? `Server error (HTTP ${res.status}). Please try again.` }));
        return;
      }
      const reply: TutorMsg = { role: "assistant", content: tutorText(r.data as ReplyData) };
      patchTutor(q.id, (t) => ({ ...t, loading: false, msgs: [...msgs, reply] }));
    } catch (e) {
      patchTutor(q.id, (t) => ({
        ...t,
        loading: false,
        error: e instanceof TypeError ? "Network problem. Check your connection and try again." : "Something went wrong. Please try again.",
      }));
    }
  };

  const toggleTutor = (q: NQ, n: number) => {
    const t = tutor[q.id];
    if (t?.open) {
      patchTutor(q.id, (x) => ({ ...x, open: false }));
      return;
    }
    patchTutor(q.id, (x) => ({ ...x, open: true }));
    // cached: reopening an answered question is instant and sends nothing
    if (!t || t.msgs.length === 0) runTutor(q, [{ role: "user", content: buildExplainPrompt(q, n, year), hidden: true }]);
  };

  const askFollowUp = (q: NQ) => {
    const t = tutor[q.id];
    const text = t?.draft.trim();
    if (!t || !text || t.loading) return;
    runTutor(q, [...t.msgs, { role: "user", content: text }]);
    patchTutor(q.id, (x) => ({ ...x, draft: "" }));
  };

  if (bank.length === 0) {
    return (
      <div className="mx-auto flex min-h-full max-w-md flex-col justify-center">
        <div className="rounded-2xl border border-[color:var(--m-border)] bg-[color:var(--m-surface)] px-6 py-8 text-center">
          <h2 className="text-lg font-semibold text-[color:var(--m-heading)]">Exam Papers</h2>
          <p className="mt-2 text-[15px] leading-relaxed text-[color:var(--m-muted)]">
            The {subjectName} question bank is being populated soon. Check back shortly.
          </p>
          <button
            onClick={onSwitchToBiology}
            className="mt-5 cursor-pointer rounded-lg border border-primary bg-primary px-4 py-2 text-sm font-medium text-white transition hover:bg-primary-light"
          >
            Switch to Biology ({BIOLOGY_BANK.length} questions ready)
          </button>
        </div>
      </div>
    );
  }

  /** Clicking any Topic pill selects that topic and resets the paper filter. */
  const toggleTopic = (t: string) => {
    setChemPaper(null);
    const next = sel.includes(t) ? sel.filter((x) => x !== t) : [...sel, t];
    setSel(next);
    setAllTopics(next.length === 0);
  };

  /** "All Topics" clears both the topic selection and the paper filter. */
  const selectAllTopics = () => {
    setChemPaper(null);
    setAllTopics(true);
    setSel([]);
  };

  /** Clicking a Paper pill activates it and clears the topic filter; clicking it again returns to All Topics. */
  const togglePaper = (p: ChemPaper) => {
    if (chemPaper === p) {
      selectAllTopics();
      return;
    }
    setChemPaper(p);
    setSel([]);
    setAllTopics(false);
  };

  const generate = () => {
    const p = buildPaper(filtered, count);
    setPaper(p);
    setMeta({
      subject,
      year,
      topics: activePaper || allTopics ? [] : sel,
      paper: activePaper,
      total: p.reduce((s, q) => s + q.marks, 0),
    });
    setShowModel({});
    setShowMS({});
    setScores({});
    setSaved(false);
  };

  const setMark = (key: string, v: string) => {
    setScores((s) => ({ ...s, [key]: v }));
    setSaved(false);
  };

  const total = meta?.total ?? 0;
  const markedCount = paper ? paper.filter((q) => scores[q.key] !== undefined && scores[q.key] !== "").length : 0;
  const earned = paper ? paper.reduce((n, q) => n + (Number(scores[q.key]) || 0), 0) : 0;
  const pct = total > 0 ? (earned / total) * 100 : 0;
  const grade = meta ? gradeFor(meta.subject, pct) : "U";

  const savePaper = () => {
    if (!meta || markedCount === 0) return;
    onSavePaper({
      id: uid(),
      subject: meta.subject,
      topic: meta.paper ? `AQA 7405 ${meta.paper}` : meta.topics.length === 0 ? "All Topics" : meta.topics.join(", "),
      year: meta.year,
      score: earned,
      totalMarks: total,
      percentage: Math.round(pct * 10) / 10,
      grade,
      dateISO: new Date().toISOString(),
    });
    setSaved(true);
  };

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <div className="space-y-5 print:hidden">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[color:var(--m-heading)]">Exam Papers</h1>
          <p className="mt-1 text-sm text-[color:var(--m-muted)]">
            {SUBJECT_LABEL[subject]} · {year === 12 ? "Year 12 (AS)" : "Year 13 (Full A-Level)"}
          </p>
        </div>

        <div>
          <Label>Topics</Label>
          <div className="grid gap-2 sm:grid-cols-2">
            <TopicCard on={allTopics && !activePaper} onClick={selectAllTopics} num="★" name="All topics" wide />
            {topics.map((t) => {
              const m = /^([\d.]+)\s+(.*)$/.exec(t);
              return <TopicCard key={t} on={!activePaper && !allTopics && sel.includes(t)} onClick={() => toggleTopic(t)} num={m ? m[1] : "•"} name={m ? m[2] : t} />;
            })}
          </div>

          {isChem && (
            <div className="mt-4">
              <Label>Or pick an AQA 7405 paper</Label>
              <div className="flex flex-wrap gap-2">
                {CHEM_PAPERS.map((p) => (
                  <Pill key={p} on={activePaper === p} onClick={() => togglePaper(p)}>
                    {p}
                  </Pill>
                ))}
              </div>
            </div>
          )}

          <p className="mt-2 text-xs text-[color:var(--m-faint)]" aria-live="polite">
            {filtered.length} question{filtered.length === 1 ? "" : "s"} available
          </p>
        </div>

        <div>
          <Label>Number of questions</Label>
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1 rounded-lg border border-[color:var(--m-border)] bg-[color:var(--m-surface)]">
              <button
                onClick={() => setCount((c) => Math.max(1, c - 1))}
                aria-label="Fewer questions"
                className="px-3 py-1.5 text-[color:var(--m-muted)] transition hover:text-[color:var(--m-text)]"
              >
                −
              </button>
              <span className="w-8 text-center text-sm font-medium text-[color:var(--m-text)]" aria-live="polite">
                {count}
              </span>
              <button
                onClick={() => setCount((c) => Math.min(20, c + 1))}
                aria-label="More questions"
                className="px-3 py-1.5 text-[color:var(--m-muted)] transition hover:text-[color:var(--m-text)]"
              >
                +
              </button>
            </div>
            <input
              type="range"
              min={1}
              max={20}
              value={count}
              onChange={(e) => setCount(Number(e.target.value))}
              aria-label="Number of questions"
              className="min-w-[140px] flex-1 accent-primary"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={generate}
            disabled={filtered.length === 0}
            className="cursor-pointer rounded-lg border border-primary bg-primary px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-primary/30 transition hover:border-primary-light hover:bg-primary-light disabled:cursor-not-allowed disabled:border-[color:var(--m-border)] disabled:bg-[color:var(--m-track)] disabled:text-[color:var(--m-faint)]"
          >
            {paper ? "New paper" : "Generate paper"}
          </button>
          <button
            onClick={() => window.print()}
            disabled={!paper}
            className="cursor-pointer rounded-lg border border-[color:var(--m-border)] px-4 py-2 text-sm text-[color:var(--m-text)] transition hover:border-[color:var(--m-border-strong)] disabled:cursor-not-allowed disabled:opacity-40"
          >
            Print / Save PDF
          </button>
        </div>
      </div>

      {paper && meta && (
        <article className="paper m-paper mx-auto max-w-3xl rounded-sm border border-neutral-300 bg-white p-6 font-sans text-neutral-950 shadow-sm [color-scheme:light] sm:p-10">
          <header className="mb-6 flex flex-wrap items-end justify-between gap-3 border-b-2 border-black pb-3 font-sans">
            <div className="min-w-0">
              <h2 className="text-[17px] font-bold uppercase leading-snug text-neutral-950">{EXAM_TITLE[meta.subject][meta.year]}</h2>
              <p className="mt-0.5 text-[13px] text-neutral-700">
                Custom Practice Paper ·{" "}
                {meta.paper
                  ? meta.paper
                  : meta.topics.length === 0
                    ? "All Topics"
                    : meta.topics.length <= 3
                      ? meta.topics.join(", ")
                      : "Selected Topics"}
              </p>
            </div>
            <div className="shrink-0 border border-black px-3 py-1.5 font-sans text-xs leading-relaxed text-neutral-950">
              <div>Total marks: {meta.total}</div>
              <div>Time allowed: {Math.round(meta.total * 1.2)} minutes</div>
            </div>
          </header>

          <div className="mb-6 flex flex-wrap justify-end gap-2 print:hidden">
            <button
              className={sheetBtn}
              onClick={() => setShowMS(Object.fromEntries(paper.map((q) => [q.key, true])))}
            >
              Reveal All Mark Schemes
            </button>
            <button
              className={sheetBtn}
              onClick={() => {
                setShowMS({});
                setShowModel({});
              }}
            >
              Hide All
            </button>
          </div>

          {paper.length < count && (
            <p className="mb-6 font-sans text-[13px] text-neutral-600 print:hidden">
              Only {paper.length} matching question{paper.length === 1 ? "" : "s"} available for this selection.
            </p>
          )}

          <ol className="space-y-9">
            {paper.map((q, i) => {
              const { stem, options, parts, endMarks } = layoutQuestion(q);
              const t = tutor[q.id];
              return (
                <li key={q.key} className="m-q">
                  <div className="mb-1.5 font-sans text-[15.5px] font-bold text-neutral-950">Q{i + 1}.</div>
                  <div className="min-w-0">
                    {stem ? (
                      <PaperMd className="mb-3 pl-6" leading="!leading-relaxed">
                        {stem}
                      </PaperMd>
                    ) : parts.length === 0 && options.length === 0 ? (
                      <p className="pl-6 font-sans text-[15px] italic text-neutral-600">Question text unavailable.</p>
                    ) : null}

                    {q.svg && (
                      // Diagrams are shown 15% smaller (CSS zoom shrinks the layout box too, so no dead space is left below).
                      <div className="my-2 flex justify-center overflow-x-auto">
                        <div className="[zoom:0.85]" dangerouslySetInnerHTML={{ __html: q.svg }} />
                      </div>
                    )}

                    <Options options={options} className="pl-6" />

                    {parts.map((p, j) => (
                      <div key={j} className="mt-2.5 flex items-start justify-between gap-4 pl-6 leading-relaxed">
                        <span className="w-7 shrink-0 font-sans text-[15.25px] leading-relaxed text-neutral-950">{p.label}</span>
                        <div className="min-w-0 flex-1">
                          <PaperMd leading="!leading-relaxed">{p.text}</PaperMd>
                          <Options options={p.options} />
                        </div>
                        {p.marks > 0 && (
                          <span className="shrink-0 self-end whitespace-nowrap font-sans text-[15.25px] font-bold leading-relaxed text-neutral-950">
                            {markLabel(p.marks)}
                          </span>
                        )}
                      </div>
                    ))}

                    <Marks n={endMarks} />
                  </div>

                  <div className="mt-3 space-y-3 pl-6">
                    <div className="flex flex-wrap items-center gap-2 pt-1 print:hidden">
                      <button
                        className={sheetBtn}
                        aria-expanded={!!showModel[q.key]}
                        onClick={() => setShowModel((s) => ({ ...s, [q.key]: !s[q.key] }))}
                      >
                        {showModel[q.key] ? "Hide Model Answer" : "Show Model Answer"}
                      </button>
                      <button
                        className={sheetBtn}
                        aria-expanded={!!showMS[q.key]}
                        onClick={() => setShowMS((s) => ({ ...s, [q.key]: !s[q.key] }))}
                      >
                        {showMS[q.key] ? "Hide Mark Scheme" : "Show Mark Scheme"}
                      </button>
                      <button className={explainBtn} aria-expanded={!!t?.open} onClick={() => toggleTutor(q, i + 1)}>
                        Explain with AI
                      </button>
                      {q.marks > 0 && (
                        <label className="ml-auto flex items-center gap-1.5 font-sans text-[13px] text-neutral-700 print:hidden">
                          Mark:
                          <select
                            value={scores[q.key] ?? ""}
                            onChange={(e) => setMark(q.key, e.target.value)}
                            aria-label={`Your mark for question ${i + 1}`}
                            className="rounded border border-neutral-300 bg-white px-1.5 py-1 text-[13px] text-neutral-950 outline-none focus:border-primary"
                          >
                            <option value="">–</option>
                            {Array.from({ length: q.marks + 1 }, (_, k) => (
                              <option key={k} value={k}>
                                {k}
                              </option>
                            ))}
                          </select>
                          / {q.marks}
                        </label>
                      )}
                    </div>

                    {showModel[q.key] && (
                      <div className="rounded border border-neutral-300 bg-neutral-50 px-4 py-3">
                        <div className="mb-1 font-sans text-[11px] font-semibold uppercase tracking-wider text-neutral-600">
                          Model answer
                        </div>
                        {q.model ? (
                          <ModelAnswer text={q.model} />
                        ) : (
                          <p className="font-sans text-[15px] italic text-neutral-600">No model answer available.</p>
                        )}
                      </div>
                    )}

                    {showMS[q.key] && <MarkSchemeTable number={i + 1} q={q} />}

                    {t?.open && (
                      <TutorDrawer
                        n={i + 1}
                        t={t}
                        onDraft={(v) => patchTutor(q.id, (x) => ({ ...x, draft: v }))}
                        onAsk={() => askFollowUp(q)}
                        onRetry={() => runTutor(q, t.msgs)}
                        onClose={() => patchTutor(q.id, (x) => ({ ...x, open: false }))}
                      />
                    )}
                  </div>
                </li>
              );
            })}
          </ol>

          <section className="mt-10 border-t-2 border-black pt-5 font-sans print:hidden">
            <div className="rounded-lg bg-[#111114] p-4 text-white">
              <div className="text-[12px] font-semibold uppercase tracking-wider text-neutral-400">Save paper score</div>
              <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-3">
                <div className="text-2xl font-semibold">
                  {earned} <span className="text-base font-normal text-neutral-400">/ {meta.total}</span>
                </div>
                <div className="text-[15px] text-neutral-200">{markedCount > 0 ? `${pct.toFixed(1)}%` : "—"}</div>
                <div className="flex items-center gap-2 text-[14px] text-neutral-200">
                  Predicted grade
                  {markedCount > 0 ? <GradePill grade={grade} className="min-w-[2.25rem] px-2.5 py-1 text-sm" /> : <span>—</span>}
                </div>
                <button
                  onClick={savePaper}
                  disabled={markedCount === 0 || saved}
                  className={`ml-auto cursor-pointer rounded-lg border px-4 py-2 text-sm font-medium transition disabled:cursor-not-allowed ${
                    saved
                      ? "border-emerald-400/70 bg-emerald-500/25 text-emerald-300"
                      : "border-primary bg-primary text-white hover:border-primary-light hover:bg-primary-light disabled:border-white/10 disabled:bg-white/10 disabled:text-neutral-500"
                  }`}
                >
                  {saved ? "Saved!" : "Save Score to Tracker"}
                </button>
              </div>
              <p className="mt-3 text-[12px] leading-relaxed text-neutral-400">
                {markedCount} of {paper.length} questions marked. Choose a mark under each question as you check its mark scheme. Your
                percentage is compared with the June 2026 {SUBJECT_LABEL[meta.subject]} grade boundaries. This is an indicative estimate
                only, because a practice paper is not a real exam.
              </p>
            </div>
          </section>
        </article>
      )}
    </div>
  );
}

export default function Page() {
  const [subject, setSubject] = useState<Subject>("aqa-biology");
  const [year, setYear] = useState<Year>(13);
  const [view, setView] = useState<View>("chat");
  const [marks, setMarks] = useState(0);
  const [starters, setStarters] = useState<string[]>([]);
  const [shuffle, setShuffle] = useState(0);
  const [theme, setTheme] = useState<Theme>("light");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState<HistoryFilter | null>(null);
  const [showWelcome, setShowWelcome] = useState(false);
  const [pending, setPending] = useState(0); // photos still being compressed
  const [msgs, setMsgs] = useState<UIMsg[]>([]);
  const [input, setInput] = useState("");
  const [imgs, setImgs] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingId, setLoadingId] = useState<string | null>(null); // which chat the pending request belongs to
  const [error, setError] = useState<string | null>(null);
  const [papers, setPapers] = useState<PaperRecord[]>([]);
  const [chats, setChats] = useState<SavedChat[]>([]);
  const [activeId, setActiveIdState] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [nav, setNav] = useState(false);
  const [studentName, setStudentName] = useState("");
  const [greeting, setGreeting] = useState("Hello");
  useEffect(() => {
    const h = new Date().getHours();
    setGreeting(h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening");
    setStudentName(localStorage.getItem("mobic_student_name") ?? "");
  }, [showWelcome]);
  const endRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const activeRef = useRef<string | null>(null);
  const draftRef = useRef(0); // bumps when the draft is cleared, so late photos are dropped
  const scrollRef = useRef<HTMLDivElement>(null);
  const hasContent = !!input.trim() || imgs.length > 0;

  const setActive = (id: string | null) => {
    activeRef.current = id;
    setActiveIdState(id);
  };

  // Open the view named in the URL (?view=...) and jump straight into a friend challenge (?mode=friend / ?host=...).
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const v = params.get("view");
      if (v === "chess" || params.get("mode") === "friend" || params.has("host")) {
        setView("chess");
      } else if (v === "flashcards" || v === "practicals" || v === "blitz" || v === "exam") {
        setView(v);
      }
    } catch {}
  }, []);

  // Load everything from localStorage after mount (SSR-safe).
  useEffect(() => {
    try {
      const p = JSON.parse(localStorage.getItem(PAPERS_KEY) ?? "[]");
      if (Array.isArray(p)) {
        // drop corrupt entries so the sidebar can never crash or divide by zero
        setPapers(
          p.filter(
            (x) =>
              x &&
              typeof x.id === "string" &&
              SUBJECTS.some((s) => s.id === x.subject) &&
              typeof x.dateISO === "string" &&
              typeof x.grade === "string" &&
              Number.isFinite(x.score) &&
              Number.isFinite(x.totalMarks) &&
              x.totalMarks > 0 &&
              Number.isFinite(x.percentage),
          ),
        );
      }
    } catch {}
    try {
      const c = JSON.parse(localStorage.getItem(CHATS_KEY) ?? "[]");
      if (Array.isArray(c))
        setChats(
          c
            .filter((x) => x && typeof x.id === "string" && Array.isArray(x.messages))
            .sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0)),
        );
    } catch {}
    try {
      const s = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "null");
      if (s) {
        if (SUBJECTS.some((x) => x.id === s.subject)) setSubject(s.subject);
        if (s.year === 12 || s.year === 13) setYear(s.year);
        if (s.theme === "dark" || s.theme === "light") setTheme(s.theme);
        if (typeof s.marks === "number" && s.marks >= 0 && s.marks <= 20) setMarks(s.marks);
      }
    } catch {}
    // first visit only: no name key saved yet (never for friend-challenge links, which go straight to the chessboard)
    try {
      const query = new URLSearchParams(window.location.search);
      const friendLink = query.get("mode") === "friend" || query.has("host");
      setShowWelcome(!friendLink && localStorage.getItem("mobic_student_name") === null);
    } catch {}
    setReady(true);
  }, []);
  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(PAPERS_KEY, JSON.stringify(papers.slice(0, MAX_PAPERS)));
    } catch {}
  }, [papers, ready]);
  useEffect(() => {
    if (ready) persistChats(chats);
  }, [chats, ready]);
  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify({ subject, year, marks, theme }));
    } catch {}
  }, [subject, year, marks, theme, ready]);
  // Match the page behind the app (visible on mobile overscroll) to the theme.
  useEffect(() => {
    document.body.style.backgroundColor = THEMES[theme]["--m-canvas"];
    document.documentElement.style.colorScheme = theme;
  }, [theme]);
  // Sampled after mount only, so server and client render the same HTML (no hydration mismatch).
  useEffect(() => {
    if (ready) setStarters((prev) => samplePrompts(PROMPT_BANK[subject], prev));
  }, [subject, shuffle, ready]);
  // Escape closes the mobile menu.
  useEffect(() => {
    if (!nav) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setNav(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [nav]);
  useEffect(() => {
    if (view !== "chat") return;
    const last = msgs[msgs.length - 1];
    if (!last) {
      scrollRef.current?.scrollTo({ top: 0 });
      return;
    }
    if (last.role === "user") {
      // just sent: bring the question and loading dots into view
      endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    } else {
      // reply arrived (or chat opened): stop at the START of the answer
      document.getElementById(`msg-${last.id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [msgs, view]);

  /** Average percentage of the saved practice papers for each subject. */
  const paperStats = useMemo(
    () =>
      SUBJECTS.map((s) => {
        const e = papers.filter((p) => p.subject === s.id);
        const avg = e.length ? e.reduce((a, b) => a + b.percentage, 0) / e.length : 0;
        return { ...s, n: e.length, avg, grade: e.length ? gradeFor(s.id, avg) : "" };
      }),
    [papers],
  );

  const saveChat = (id: string, messages: UIMsg[], subj: Subject) =>
    setChats((prev) => {
      const old = prev.find((c) => c.id === id);
      const chat: SavedChat = {
        id,
        title: old?.title ?? titleFrom(messages),
        subject: subj,
        messages: stripImages(messages),
        createdAt: old?.createdAt ?? Date.now(),
        updatedAt: Date.now(),
      };
      return [chat, ...prev.filter((c) => c.id !== id)].slice(0, MAX_CHATS);
    });

  /** File picker, paste and drop all come through here: every photo is compressed BEFORE it is stored. */
  const addFiles = (files: File[]) => {
    const images = files.filter((f) => f.type.startsWith("image/"));
    if (images.length < files.length) setError("Only image files can be attached.");
    const batch = images.slice(0, Math.max(0, MAX_IMAGES - imgs.length - pending));
    if (!batch.length) return;
    const draft = draftRef.current;
    setPending((n) => n + batch.length);
    Promise.allSettled(batch.map(compressImage)).then((results) => {
      setPending((n) => n - batch.length);
      if (draft !== draftRef.current) return;
      const done = results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
      setImgs((p) => [...p, ...done].slice(0, MAX_IMAGES));
      if (done.length < batch.length) setError("Couldn't read that image. Try a JPG or PNG, or take a screenshot.");
    });
  };

  const onPaste = (e: ClipboardEvent) => {
    if (view !== "chat") return;
    const f = Array.from(e.clipboardData.items)
      .filter((i) => i.type.startsWith("image/"))
      .map((i) => i.getAsFile())
      .filter((x): x is File => !!x);
    if (f.length) {
      e.preventDefault();
      addFiles(f);
    }
  };

  const onDragOver = (e: DragEvent) => {
    if (view === "chat" && Array.from(e.dataTransfer.types).includes("Files")) e.preventDefault();
  };

  const onDrop = (e: DragEvent) => {
    if (view !== "chat" || !e.dataTransfer.files.length) return;
    e.preventDefault();
    addFiles(Array.from(e.dataTransfer.files));
  };

  const reset = () => {
    draftRef.current++;
    setMsgs([]);
    setInput("");
    setImgs([]);
    setError(null);
    setActive(null);
    setShuffle((n) => n + 1);
  };

  /** Switch between Chat, Exam Papers, Speed Blitz, Revision Chess, Flashcards and Required Practicals. Keeps the current chat. */
  const goView = (v: View) => {
    setView(v);
    setNav(false);
    setSettingsOpen(false);
    if (v === "exam" || v === "blitz" || v === "chess" || v === "flashcards" || v === "practicals")
      scrollRef.current?.scrollTo({ top: 0 });
  };

  /** Back to the Chat welcome screen. Subject, year and theme are kept. */
  const newChat = () => {
    reset();
    goView("chat");
  };

  /** Subject cards on the welcome screen: keeps anything already typed or attached. */
  const chooseSubject = (s: Subject) => {
    setSubject(s);
    setError(null);
  };

  const pick = (s: Subject) => {
    if (s === subject) return;
    setSubject(s);
    reset();
  };

  const openChat = (c: SavedChat) => {
    draftRef.current++;
    setView("chat");
    setSubject(c.subject);
    setMsgs(c.messages);
    setInput("");
    setImgs([]);
    setError(null);
    setActive(c.id);
    setNav(false);
  };

  const deleteChat = (id: string) => {
    setChats((p) => p.filter((c) => c.id !== id));
    if (activeRef.current === id) reset();
  };

  const openHistory = (f: HistoryFilter) => {
    setNav(false);
    setHistoryOpen(f);
  };

  const send = async (override?: string) => {
    const chip = override !== undefined;
    const im = chip ? [] : imgs;
    const q = (override ?? input).trim();
    if (loading || (!chip && pending > 0) || (!q && !im.length)) return;
    const text = q || IMAGE_ONLY_PROMPT;
    const user: UIMsg = { id: uid(), role: "user", content: text, images: im, createdAt: Date.now() };
    const next = [...msgs, user];
    const chatId = activeRef.current ?? uid();
    const subj = subject;
    setActive(chatId);
    setMsgs(next);
    saveChat(chatId, next, subj);
    if (!chip) {
      setInput("");
      setImgs([]);
    }
    setError(null);
    setLoading(true);
    setLoadingId(chatId);

    const ctx = `[Context: ${year === 12 ? "Year 12 (AS) student, keep to AS content." : "Year 13 student, full A-Level content allowed."}]\n`;
    // Past turns are text only: photos are sent once, with the message they belong to.
    const payload = next.map((m, i) => ({ role: m.role, content: i === next.length - 1 ? ctx + m.content : m.content }));

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: payload,
          subject: subj,
          marks,
          images: im.map(toInline).filter(Boolean),
        }),
      });
      // Platform errors (for example Vercel's 413 for an oversized request) are not JSON: show the real status.
      if (!(res.headers.get("content-type") ?? "").includes("application/json")) {
        if (activeRef.current === chatId)
          setError(
            res.status === 413
              ? "Your photos are too large to send (HTTP 413). Remove one and try again."
              : `The server returned HTTP ${res.status}${res.statusText ? ` ${res.statusText}` : ""}. Please try again.`,
          );
        return;
      }
      const r = await res.json();
      if (!r.ok || !r.data) {
        if (activeRef.current === chatId) setError(r.error?.message ?? `Server error (HTTP ${res.status}). Please try again.`);
        return;
      }
      const d = r.data;
      // normalise so the UI never meets a missing array
      d.markScheme = Array.isArray(d.markScheme) ? d.markScheme : [];
      d.examinerTraps = Array.isArray(d.examinerTraps) ? d.examinerTraps : [];
      d.nextSteps = Array.isArray(d.nextSteps) ? d.nextSteps : [];
      const reply: UIMsg = {
        id: uid(),
        role: "assistant",
        // sent back as history, so follow-ups can see the question, mark scheme and working
        content: [d.specTag, d.summary, d.explanation, ...d.markScheme, d.working].filter(Boolean).join("\n").slice(0, 6000),
        data: d,
        model: r.model,
        createdAt: Date.now(),
      };
      const final = [...next, reply];
      saveChat(chatId, final, subj);
      if (activeRef.current === chatId) setMsgs(final);
    } catch (e) {
      if (activeRef.current === chatId)
        setError(
          e instanceof TypeError
            ? "Network problem. Check your connection and try again."
            : `Something went wrong (${e instanceof Error ? e.message : "unknown error"}). Please try again.`,
        );
    } finally {
      setLoading(false);
      setLoadingId(null);
    }
  };

  const showLoading = loading && loadingId === activeId;
  /** Something modal is on top: everything behind it must leave the tab order and the accessibility tree. */
  const gameOpen = view === "blitz" || view === "chess" || view === "flashcards" || view === "practicals";
  const covered = gameOpen || settingsOpen || !!historyOpen || showWelcome;

  /** Remember what had focus before a modal opened, and give it back when the modal closes (WCAG 2.4.3). */
  const lastFocus = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const onIn = (e: FocusEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && !t.closest("[role=dialog],[data-focus],[data-mobic-welcome]")) lastFocus.current = t;
    };
    document.addEventListener("focusin", onIn);
    return () => document.removeEventListener("focusin", onIn);
  }, []);
  const wasCovered = useRef(false);
  useEffect(() => {
    if (wasCovered.current && !covered) {
      const el = lastFocus.current;
      if (el && el.isConnected) requestAnimationFrame(() => el.focus());
    }
    wasCovered.current = covered;
  }, [covered]);

  /** Consecutive days (ending today or yesterday) with a saved paper or chat. */
  const streak = useMemo(() => {
    const day = (t: number) => new Date(t).toDateString();
    const days = new Set<string>([...papers.map((r) => day(new Date(r.dateISO).getTime())), ...chats.map((c) => day(c.updatedAt))]);
    const d = new Date();
    if (!days.has(d.toDateString())) d.setDate(d.getDate() - 1);
    let n = 0;
    while (days.has(d.toDateString())) {
      n++;
      d.setDate(d.getDate() - 1);
    }
    return n;
  }, [papers, chats]);

  const sidebar = (
    <aside
      inert={covered}
      className={`fixed inset-y-0 left-0 z-40 flex w-[300px] flex-col border-r border-[color:var(--m-divider)] bg-[color:var(--m-sidebar)] transition-transform md:static md:translate-x-0 print:hidden ${
        nav ? "translate-x-0" : "-translate-x-full"
      }`}
    >
      <div className="px-5 py-4">
        <button onClick={newChat} className="group flex cursor-pointer items-center gap-3 text-left" aria-label="Mobic AI home, start a new chat">
          <Brand theme={theme} />
        </button>
      </div>

      <nav aria-label="Main" className="space-y-0.5 px-4 pb-4">
        <div className="px-3 pb-1 pt-1 text-xs font-semibold text-[color:var(--m-faint)]">Learn</div>
        <NavItem active={view === "chat"} onClick={() => goView("chat")} icon={<ChatIcon size={16} />}>
          Chat
        </NavItem>
        <NavItem active={view === "exam"} onClick={() => goView("exam")} icon={<PaperIcon size={16} />} accent>
          Exam Papers
        </NavItem>
        <div className="px-3 pb-1 pt-4 text-xs font-semibold text-[color:var(--m-faint)]">Practise</div>
        <NavItem active={view === "blitz"} onClick={() => goView("blitz")} icon={<span className="text-xs font-bold">⚡</span>} accent>
          Speed Blitz
        </NavItem>
        <NavItem active={view === "chess"} onClick={() => goView("chess")} icon={<ChessIcon size={16} />} accent>
          Revision Chess
        </NavItem>
        <NavItem active={view === "flashcards"} onClick={() => goView("flashcards")} icon={<CardsIcon size={16} />} accent>
          Flashcards
        </NavItem>
        <NavItem active={view === "practicals"} onClick={() => goView("practicals")} icon={<FlaskIcon size={16} />} accent>
          Required Practicals
        </NavItem>
      </nav>

      <div className="flex-1 space-y-6 overflow-y-auto border-t border-[color:var(--m-divider)] px-5 py-5">
        <div>
          <Label>Subject</Label>
          <div className="flex flex-wrap gap-2">
            {SUBJECTS.map((s) => (
              <Pill key={s.id} on={subject === s.id} onClick={() => pick(s.id)}>
                {s.label}
              </Pill>
            ))}
          </div>
          <div className="mt-2.5 flex items-center gap-1.5 text-xs text-[color:var(--m-muted)]">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <rect x="4" y="11" width="16" height="10" rx="2" />
              <path d="M8 11V7a4 4 0 0 1 8 0v4" />
            </svg>
            {SPEC[subject]}
          </div>
        </div>

        <div>
          <Label>Year</Label>
          <div className="grid grid-cols-2 gap-2">
            {([12, 13] as Year[]).map((y) => (
              <Pill key={y} on={year === y} onClick={() => setYear(y)} className="px-2 text-center text-xs leading-tight">
                {y === 12 ? "Year 12 (AS)" : "Year 13 (Full A-Level)"}
              </Pill>
            ))}
          </div>
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <div className="text-[13px] font-semibold text-[color:var(--m-muted)]">Recent chats</div>
            <button
              onClick={newChat}
              className="min-h-6 px-1 text-xs text-[color:var(--m-muted)] hover:text-[color:var(--m-text)]"
            >
              New chat
            </button>
          </div>
          {chats.length === 0 ? (
            <div className="text-xs text-[color:var(--m-faint)]">Your conversations will appear here.</div>
          ) : (
            <ul className="max-h-64 space-y-1.5 overflow-y-auto">
              {chats.map((c) => (
                <li key={c.id} className="group relative">
                  <button
                    onClick={() => openChat(c)}
                    className={`w-full rounded-lg border px-3 py-2 pr-8 text-left transition ${
                      c.id === activeId ? "border-primary-light/50 bg-primary/15" : "border-[color:var(--m-border)] hover:border-[color:var(--m-border-strong)]"
                    }`}
                  >
                    <div className="truncate text-[13px] text-[color:var(--m-text)]">{c.title}</div>
                    <div className="truncate text-[11px] text-[color:var(--m-faint)]">
                      {SUBJECTS.find((s) => s.id === c.subject)?.label} ·{" "}
                      {new Date(c.updatedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
                    </div>
                  </button>
                  <button
                    onClick={() => deleteChat(c.id)}
                    aria-label="Delete chat"
                    className="absolute right-1 top-1 rounded p-1.5 text-[color:var(--m-faint)] transition hover:text-[color:var(--m-text)] focus:opacity-100 md:opacity-0 md:group-hover:opacity-100"
                  >
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
                      <path d="M6 6l12 12M18 6 6 18" />
                    </svg>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <div className="text-[13px] font-semibold text-[color:var(--m-muted)]">Paper averages</div>
            <button
              onClick={() => openHistory("all")}
              className="min-h-6 px-1 text-xs text-[color:var(--m-muted)] hover:text-[color:var(--m-text)]"
            >
              View History
            </button>
          </div>
          <div className="space-y-1 rounded-xl border border-[color:var(--m-divider)] bg-[color:var(--m-canvas)] p-1.5">
            {paperStats.map((s) => (
              <button
                key={s.id}
                onClick={() => openHistory(s.id)}
                className="w-full cursor-pointer space-y-1.5 rounded-lg px-2 py-2 text-left transition hover:bg-[color:var(--m-surface)]"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-[color:var(--m-text)]">{s.label}</span>
                  {s.n ? (
                    <span className="flex items-center gap-2 text-[color:var(--m-muted)]">
                      {Math.round(s.avg)}%
                      <GradePill grade={s.grade} className="w-8" />
                    </span>
                  ) : (
                    <span className="text-[color:var(--m-faint)]">No papers saved</span>
                  )}
                </div>
                <Bar pct={s.n ? s.avg : 0} />
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="border-t border-[color:var(--m-divider)] px-5 py-3 text-[11px] text-[color:var(--m-faint)]">Built by Omar Hawamda</div>
    </aside>
  );

  return (
    <div data-mobic data-theme={theme} style={THEMES[theme] as CSSProperties} className="flex h-dvh bg-[color:var(--m-canvas)] text-[color:var(--m-text)]">
      <style dangerouslySetInnerHTML={{ __html: THEME_CSS }} />
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[200] focus:rounded-lg focus:bg-[#1E40AF] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white">
        Skip to main content
      </a>
      {sidebar}
      {nav && <div className="fixed inset-0 z-30 bg-black/60 md:hidden print:hidden" onClick={() => setNav(false)} />}

      <main id="main" tabIndex={-1} inert={covered} className="flex min-w-0 flex-1 flex-col outline-none" onPaste={onPaste} onDragOver={onDragOver} onDrop={onDrop}>
        <header className="flex h-14 shrink-0 items-center gap-2 border-b border-[color:var(--m-divider)] px-3 print:hidden sm:gap-3 sm:px-4">
          <button onClick={() => setNav(true)} className="text-[color:var(--m-muted)] md:hidden" aria-label="Open menu">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
              <path d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
          <div role="group" aria-label="View" className="flex shrink-0 items-center gap-1 rounded-xl bg-[color:var(--m-box)] p-1">
            {(["chat", "exam"] as View[]).map((v) => (
              <button
                key={v}
                aria-current={view === v ? "page" : undefined}
                onClick={() => goView(v)}
                className={`flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border px-3.5 py-1.5 text-[13px] transition ${
                  view === v
                    ? "border-transparent bg-primary font-semibold text-white shadow-sm"
                    : "border-transparent font-medium text-[color:var(--m-muted)] hover:text-[color:var(--m-text)]"
                }`}
              >
                {v === "exam" && <PaperIcon />}
                {v === "chat" ? "Chat" : "Exam Papers"}
              </button>
            ))}
          </div>
          <div className="hidden min-w-0 truncate text-sm lg:block">{SUBJECT_LABEL[subject]}</div>
          <span className="hidden text-xs text-[color:var(--m-faint)] xl:inline">
            {year === 12 ? "Year 12 (AS)" : "Year 13 (Full A-Level)"}
          </span>
          <div className="ml-auto flex shrink-0 items-center gap-2">
            <button onClick={newChat} className="whitespace-nowrap rounded-lg border border-[color:var(--m-border)] px-2 py-1 text-xs max-[379px]:hidden text-[color:var(--m-muted)] transition hover:text-[color:var(--m-text)] sm:px-3">
              New chat
            </button>
            <button
              onClick={() => setSettingsOpen(true)}
              aria-label="Settings"
              title="Settings"
              className="cursor-pointer rounded-lg border border-[color:var(--m-border)] p-1.5 text-[color:var(--m-muted)] transition hover:text-[color:var(--m-text)]"
            >
              <SettingsIcon />
            </button>
          </div>
        </header>

        <div ref={scrollRef} className="m-scroll flex-1 overflow-y-auto px-4 py-8 max-md:pb-24 [background:radial-gradient(60%_40%_at_50%_0%,rgb(var(--m-primary-rgb)/0.10),transparent)]">
          <div className={view === "exam" ? "" : "hidden"}>
            <ExamView
              key={`${subject}-${year}`}
              subject={subject}
              year={year}
              onSwitchToBiology={() => pick("aqa-biology")}
              onSavePaper={(r) => setPapers((p) => [r, ...p])}
            />
          </div>
          <div className={`mx-auto flex-col gap-7 ${msgs.length === 0 ? "max-w-4xl" : "max-w-3xl"} ${view === "chat" ? "flex" : "hidden"}`}>
            {msgs.length === 0 && (
              <div className="space-y-8">
                <Dashboard
                  name={studentName}
                  greeting={greeting}
                  subject={subject}
                  year={year}
                  stats={paperStats}
                  streak={streak}
                  papersDone={papers.length}
                  lastChat={chats[0] ?? null}
                  onSubject={chooseSubject}
                  onPractise={(sj) => { if (sj !== subject) pick(sj); goView("exam"); }}
                  onOpenChat={openChat}
                  onGo={goView}
                />
                <section aria-labelledby="ask-h">
                  <div className="mb-3 flex items-center justify-between">
                    <h2 id="ask-h" className="text-xl font-bold text-[color:var(--m-heading)]">Try asking</h2>
                    <button onClick={() => setShuffle((n) => n + 1)} className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold text-[color:var(--m-accent-text)] transition hover:bg-primary/10">
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                        <path d="M21 12a9 9 0 1 1-2.6-6.4M21 3v6h-6" />
                      </svg>
                      Shuffle
                    </button>
                  </div>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {starters.map((q) => (
                      <button key={q} disabled={loading} onClick={() => send(q)} className="rounded-xl border border-[color:var(--m-border)] bg-[color:var(--m-surface)] px-4 py-3.5 text-left text-[14px] leading-relaxed text-[color:var(--m-muted)] transition hover:border-primary-light/60 hover:text-[color:var(--m-text)] disabled:opacity-40">
                        {q}
                      </button>
                    ))}
                  </div>
                </section>
              </div>
            )}

            {msgs.length > 0 && <h1 className="sr-only">Conversation</h1>}

            {msgs.map((m) => (
              <div key={m.id} id={`msg-${m.id}`} className="scroll-mt-4">
                {m.role === "user" ? (
                  <div className="flex justify-end">
                    <div className="max-w-[85%] space-y-2 rounded-xl rounded-br-sm bg-primary px-4 py-3 text-white shadow-md shadow-primary/20">
                      {!!m.images?.length && (
                        <div className="flex flex-wrap gap-2">
                          {m.images.map((u, i) => (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img key={i} src={u} alt="Attachment" className="h-24 rounded-lg border border-[color:var(--m-border)] object-cover" />
                          ))}
                        </div>
                      )}
                      <div className="whitespace-pre-wrap text-[16px] font-normal leading-relaxed text-white">{m.content}</div>
                    </div>
                  </div>
                ) : m.data ? (
                  <Reply m={m} busy={loading} onStep={send} />
                ) : null}
              </div>
            ))}

            {showLoading && (
              <div role="status" className="flex items-center gap-3 text-[15px] text-[color:var(--m-muted)]">
                <span className="flex gap-1" aria-hidden>
                  <span className="h-2 w-2 animate-bounce rounded-full bg-[color:var(--m-muted)] [animation-delay:-0.3s]" />
                  <span className="h-2 w-2 animate-bounce rounded-full bg-[color:var(--m-muted)] [animation-delay:-0.15s]" />
                  <span className="h-2 w-2 animate-bounce rounded-full bg-[color:var(--m-muted)] [animation-delay:0s]" />
                </span>
                Thinking...
              </div>
            )}
            <div ref={endRef} />
          </div>
        </div>

        {view === "chat" && (
          <div className="shrink-0 px-4 pb-20 pt-2 md:pb-4 print:hidden">
            <div className="mx-auto max-w-3xl space-y-2.5">
              {error && <div role="alert" className="rounded-lg border border-[color:var(--m-error-border)] bg-[color:var(--m-error-bg)] px-3 py-2 text-sm text-[color:var(--m-error-text)]">{error}</div>}

              <div className="-mx-4 flex items-center gap-1.5 overflow-x-auto px-4 pb-0.5 [scrollbar-width:none]">
                <span className="mr-1 shrink-0 text-[13px] font-semibold text-[color:var(--m-muted)]">Marks</span>
                {[0, 1, 2, 3, 4, 5, 6].map((n) => (
                  <button
                    key={n}
                    onClick={() => setMarks(n)}
                    aria-pressed={marks === n}
                    className={`shrink-0 rounded-full border px-2.5 py-1 text-xs transition ${
                      marks === n ? "border-primary-light/50 bg-primary/15 text-[color:var(--m-text)]" : "border-[color:var(--m-border)] text-[color:var(--m-muted)] hover:text-[color:var(--m-text)]"
                    }`}
                  >
                    {n === 0 ? "Auto" : `${n}m`}
                  </button>
                ))}
              </div>

              {(imgs.length > 0 || pending > 0) && (
                <div className="flex flex-wrap items-center gap-2">
                  {imgs.map((u, i) => (
                    <div key={i} className="relative">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={u} alt="Attachment preview" className="h-16 rounded-lg border border-[color:var(--m-border)] object-cover" />
                      <button
                        onClick={() => setImgs((p) => p.filter((_, j) => j !== i))}
                        className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full border border-[color:var(--m-border)] bg-[color:var(--m-surface)] text-xs text-[color:var(--m-muted)] hover:text-[color:var(--m-text)]"
                        aria-label="Remove image"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                  {pending > 0 && (
                    <span role="status" className="text-xs text-[color:var(--m-muted)]">
                      Preparing photo...
                    </span>
                  )}
                </div>
              )}

              <div className="flex items-end gap-2 rounded-2xl border border-[color:var(--m-border)] bg-[color:var(--m-surface)] p-2 shadow-lg shadow-black/10 transition-all duration-200 focus-within:border-primary/70 focus-within:ring-4 focus-within:ring-primary/20">
                <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => { addFiles(Array.from(e.target.files ?? [])); e.target.value = ""; }} />
                <button onClick={() => fileRef.current?.click()} className="rounded-lg p-2 text-[color:var(--m-muted)] transition hover:text-[color:var(--m-text)]" aria-label="Attach image" title="Attach image (or Ctrl+V a screenshot)">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <rect x="3" y="3" width="18" height="18" rx="2" />
                    <circle cx="9" cy="9" r="1.5" />
                    <path d="m21 15-4.5-4.5L6 21" />
                  </svg>
                </button>
                <textarea
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    // ignore Enter while an IME (e.g. Japanese/Chinese keyboard) is composing text
                    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      send();
                    }
                  }}
                  rows={1}
                  aria-label="Your question or answer"
                  placeholder="Ask a question, paste an exam question, or add your answer to get it marked..."
                  className="max-h-40 min-h-[44px] flex-1 resize-none bg-transparent px-1 py-2 text-[15px] leading-relaxed text-[color:var(--m-text)] outline-none placeholder:text-[color:var(--m-faint)]"
                />
                <button
                  onClick={() => send()}
                  disabled={loading || pending > 0 || !hasContent}
                  className={`rounded-xl border px-5 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:border-[color:var(--m-border)] disabled:bg-[color:var(--m-track)] disabled:text-[color:var(--m-faint)] ${
                    hasContent
                      ? "border-primary bg-primary text-white hover:border-primary-light hover:bg-primary-light"
                      : "border-[color:var(--m-border)] bg-[color:var(--m-btn)] text-[color:var(--m-btn-text)]"
                  }`}
                >
                  Send
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
      <nav aria-label="Quick navigation" inert={covered} className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-[color:var(--m-divider)] bg-[color:var(--m-sidebar)]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden print:hidden">
        {([
          ["chat", "Home", <ChatIcon key="c" size={20} />],
          ["exam", "Papers", <PaperIcon key="p" size={20} />],
          ["blitz", "Blitz", <span key="b" className="text-[17px] leading-5">⚡</span>],
          ["flashcards", "Cards", <CardsIcon key="f" size={20} />],
        ] as [View, string, ReactNode][]).map(([v, label, icon]) => (
          <button key={v} onClick={() => (v === "chat" ? newChat() : goView(v))} aria-current={view === v ? "page" : undefined} className={`flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold transition ${view === v ? "text-[color:var(--m-accent-text)]" : "text-[color:var(--m-faint)]"}`}>
            {icon}
            {label}
          </button>
        ))}
        <button onClick={() => setNav(true)} className="flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold text-[color:var(--m-faint)]">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M4 6h16M4 12h16M4 18h16" /></svg>
          More
        </button>
      </nav>
      {view === "blitz" && (
        <div data-focus="dark" className="fixed inset-0 z-50 overflow-y-auto bg-[#0B1226] text-slate-100">
          <BlitzGame
            onAskAI={(p) => { goView("chat"); send(p); }}
            onClose={() => goView("chat")}
          />
        </div>
      )}
      {view === "chess" && (
        <div data-focus="dark" className="fixed inset-0 z-50 overflow-y-auto bg-[#0B1226] text-slate-100">
          <ChessRevisionGame
            onAskAI={(p) => { goView("chat"); send(p); }}
            onClose={() => goView("chat")}
          />
        </div>
      )}
      {view === "flashcards" && (
        <div data-focus="dark" role="region" aria-label="Flashcards" className="fixed inset-0 z-50 overflow-y-auto bg-[#0B1226] text-slate-100">
          <FlashcardsGame onClose={() => goView("chat")} />
        </div>
      )}
      {view === "practicals" && (
        <div data-focus="dark" className="fixed inset-0 z-50 overflow-y-auto bg-[#0B1226] text-slate-100">
          <RequiredPracticals onClose={() => goView("chat")} />
        </div>
      )}
      {settingsOpen && <SettingsModal theme={theme} onTheme={setTheme} onClose={() => setSettingsOpen(false)} />}
      {historyOpen && (
        <HistoryModal
          key={historyOpen}
          records={papers}
          initial={historyOpen}
          onDelete={(id) => setPapers((p) => p.filter((r) => r.id !== id))}
          onClose={() => setHistoryOpen(null)}
        />
      )}
      {showWelcome && <NameWelcomeModal onSave={() => setShowWelcome(false)} />}
    </div>
  );
}
