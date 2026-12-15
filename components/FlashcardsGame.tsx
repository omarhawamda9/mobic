"use client";

import { toSpeakable } from "@/lib/speech";
import React, { useEffect, useMemo, useRef, useState } from "react";
import katex from "katex";
import "katex/contrib/mhchem";
import "katex/dist/katex.min.css"; // bundled with the app: no third-party CDN request

/* ────────────────────────────────────────────────────────────────────────────
   Types
──────────────────────────────────────────────────────────────────────────── */

export interface FlashcardsGameProps {
  onClose?: () => void;
  /** Inside the app shell: no brand, no back button, no full-height page. */
  embedded?: boolean;
  /** Embedded: the course chosen in the app header decides which decks show. */
  course?: Subject;
}

type Subject = "Biology" | "Chemistry" | "Mathematics" | "Physics" | "Further Maths" | "Computer Science" | "Economics";
type ShapeId = "rounded" | "sharp" | "notched" | "pill" | "tabbed";
type ViewId = "decks" | "editor" | "study";
type IconName =
  | "plus"
  | "arrowLeft"
  | "play"
  | "edit"
  | "trash"
  | "image"
  | "generate"
  | "book"
  | "check"
  | "cross"
  | "restart";

interface Card {
  id: string;
  front: string;
  back: string;
  frontImage?: string;
  backImage?: string;
  shape: ShapeId;
  themeId: string;
}

interface Deck {
  id: string;
  subject: Subject;
  title: string;
  cards: Card[];
}

interface EditorState {
  deckId: string | null;
  subject: Subject;
  title: string;
  cards: Card[];
}

interface Draft {
  editingId: string | null;
  front: string;
  back: string;
  frontImage?: string;
  backImage?: string;
  shape: ShapeId;
  themeId: string;
}

interface StudyState {
  deckId: string;
  title: string;
  subject: Subject;
  all: Card[];
  queue: Card[];
  index: number;
  mastered: Card[];
  review: Card[];
}

interface CardTheme {
  id: string;
  name: string;
  bg: string;
  border: string;
  text: string;
  accent: string;
}

/* ────────────────────────────────────────────────────────────────────────────
   Constants
──────────────────────────────────────────────────────────────────────────── */

const STORAGE_KEY = "mobic_flashcard_decks_v1";
const SUBJECTS: Subject[] = ["Biology", "Chemistry", "Mathematics", "Physics", "Further Maths", "Computer Science", "Economics"];

const C = {
  // All app colours come from the theme variables, so this screen follows light, dark, high contrast and warm.
  bg: "var(--m-canvas)",
  panel: "var(--m-surface)",
  panel2: "var(--m-surface)",
  panel3: "var(--m-box)",
  line: "var(--m-border)",
  line2: "var(--m-border-strong)",
  text: "var(--m-text)",
  muted: "var(--m-muted)",
  dim: "var(--m-faint)",
  green: "var(--m-good)",
  greenInk: "var(--m-good)",
  red: "var(--m-bad)",
  redInk: "var(--m-bad)",
};

const SUBJECT_COLOR: Record<Subject, string> = {
  Biology: "#34D399",
  Chemistry: "#FBBF24",
  Mathematics: "#38BDF8",
  Physics: "#E879F9",
  "Further Maths": "#60A5FA",
  "Computer Science": "#2DD4BF",
  Economics: "#FB7185",
};

const THEMES: CardTheme[] = [
  { id: "midnight", name: "Deep Slate", bg: "#141A26", border: "#2A3347", text: "#F1F5F9", accent: "#94A3B8" },
  { id: "cobalt", name: "Muted Cobalt", bg: "#14213A", border: "#2C416B", text: "#EAF0FA", accent: "#8FA8D4" },
  { id: "emerald", name: "Sage Emerald", bg: "#12241E", border: "#2A4A3E", text: "#E8F3EE", accent: "#8DB8A3" },
  { id: "amber", name: "Warm Ochre", bg: "#2A2112", border: "#54431F", text: "#F7F0DF", accent: "#C9A55C" },
  { id: "violet", name: "Plum", bg: "#211A2E", border: "#43375C", text: "#F0EBF7", accent: "#A99BC7" },
  { id: "crimson", name: "Dusty Rose", bg: "#2A1A1E", border: "#5A3640", text: "#F7ECEE", accent: "#C08F98" },
  { id: "teal", name: "Nordic Teal", bg: "#11262A", border: "#2A4E54", text: "#E6F2F2", accent: "#86B5B8" },
  { id: "indigo", name: "Dusk Indigo", bg: "#171A33", border: "#333A66", text: "#ECEEF9", accent: "#9AA3D6" },
  { id: "copper", name: "Terracotta", bg: "#2B1C16", border: "#5C3A2C", text: "#F8EEE8", accent: "#C99478" },
  { id: "forest", name: "Moss", bg: "#1B2315", border: "#3B4A2B", text: "#EEF3E6", accent: "#A5B98A" },
  { id: "obsidian", name: "Graphite", bg: "#17181B", border: "#34363B", text: "#EDEEF0", accent: "#9A9EA6" },
  { id: "arctic", name: "Frost Paper", bg: "#E9EEF2", border: "#B5C3CF", text: "#17212B", accent: "#4A6378" },
  { id: "parchment", name: "Warm Stone", bg: "#E8E1D3", border: "#BFB39C", text: "#2B2418", accent: "#7A6A48" },
  { id: "neon", name: "Steel Ink", bg: "#0E1620", border: "#28384A", text: "#E2EAF2", accent: "#7FA0BF" },
];

const SHAPES: { id: ShapeId; label: string }[] = [
  { id: "rounded", label: "Rounded" },
  { id: "sharp", label: "Sharp" },
  { id: "notched", label: "Notched" },
  { id: "pill", label: "Pill" },
  { id: "tabbed", label: "Tabbed" },
];

function getTheme(id: string): CardTheme {
  return THEMES.find((t) => t.id === id) || THEMES[0];
}

function uid(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

function makeSeed(): Deck[] {
  return [
    {
      id: uid(),
      subject: "Biology",
      title: "Biological Molecules",
      cards: [
        {
          id: uid(),
          shape: "rounded",
          themeId: "emerald",
          front: "What is the difference between α-glucose and β-glucose?",
          back: "In α-glucose the –OH group on carbon 1 is **below** the ring; in β-glucose it is **above** the ring. This changes how monomers join: α-glucose forms starch and glycogen (helical / branched), whereas β-glucose (alternate units inverted) forms straight cellulose chains.",
        },
        {
          id: uid(),
          shape: "tabbed",
          themeId: "cobalt",
          front: "Describe the induced-fit model of enzyme action.",
          back: "The active site is not initially perfectly complementary. Substrate binding causes the active site to change shape slightly so it becomes complementary, forming an enzyme–substrate complex. This puts strain on bonds in the substrate, lowering the activation energy.",
        },
        {
          id: uid(),
          shape: "sharp",
          themeId: "amber",
          front: "Name the bond that joins adjacent nucleotides in a polynucleotide strand and how it forms.",
          back: "A **phosphodiester bond**, formed by a condensation reaction (releasing water) between the phosphate group of one nucleotide and the 3' carbon (pentose sugar) of the next nucleotide.",
        },
      ],
    },
    {
      id: uid(),
      subject: "Chemistry",
      title: "Organic Mechanisms",
      cards: [
        {
          id: uid(),
          shape: "notched",
          themeId: "violet",
          front: "Describe the S$_N$2 mechanism for bromoethane reacting with aqueous hydroxide ions.",
          back: "1. The nucleophile OH$^-$ attacks the δ+ carbon from the side opposite the bromine (backside attack).\n2. A single concerted step: a curly arrow from the OH$^-$ lone pair to carbon, and a curly arrow from the C–Br bond to Br.\n3. One transition state; Br$^-$ leaves. Product: ethanol. Rate = $k[\\text{RBr}][\\text{OH}^-]$. Inversion of configuration occurs at a chiral centre.",
        },
        {
          id: uid(),
          shape: "pill",
          themeId: "teal",
          front: "Define a nucleophile.",
          back: "An electron-pair donor: a species with a lone pair that attacks an electron-deficient (δ+) carbon, forming a new covalent bond (e.g. OH$^-$, CN$^-$, NH$_3$).",
        },
        {
          id: uid(),
          shape: "rounded",
          themeId: "crimson",
          front: "Electrophilic addition of HBr to propene: what is the major product and why?",
          back: "**2-bromopropane**. The more stable secondary carbocation $(CH_3)_2CH^+$ forms in preference to the primary carbocation (alkyl groups are electron-donating through the inductive effect), and Br$^-$ then attacks it.",
        },
      ],
    },
    {
      id: uid(),
      subject: "Mathematics",
      title: "Differentiation & Integration",
      cards: [
        {
          id: uid(),
          shape: "sharp",
          themeId: "indigo",
          front: "Differentiate $y = x^n$ with respect to $x$.",
          back: "$$\\frac{dy}{dx} = nx^{n-1}$$ Multiply by the power, then reduce the power by 1.",
        },
        {
          id: uid(),
          shape: "tabbed",
          themeId: "amber",
          front: "State the result for $\\int x^n\\,dx$ and the restriction on $n$.",
          back: "$$\\int x^n\\,dx = \\frac{x^{n+1}}{n+1} + C, \\quad n \\neq -1$$ Don't forget the constant of integration $C$.",
        },
        {
          id: uid(),
          shape: "rounded",
          themeId: "neon",
          front: "Use the chain rule to differentiate $y = \\sin(3x^2)$.",
          back: "Let $u = 3x^2$, so $\\frac{du}{dx} = 6x$.\n$$\\frac{dy}{dx} = \\cos(3x^2)\\times 6x = 6x\\cos(3x^2)$$",
        },
      ],
    },
    {
      id: uid(),
      subject: "Physics",
      title: "Photoelectric effect and the Young modulus",
      cards: [
        {
          id: uid(),
          shape: "rounded",
          themeId: "violet",
          front: "State what is meant by the photoelectric effect.",
          back: "The emission of electrons from a metal surface when electromagnetic radiation with a frequency **above the threshold frequency** is incident on it. Each photon gives all its energy to one electron: $$hf=\\phi+E_{k(max)}$$",
        },
        {
          id: uid(),
          shape: "tabbed",
          themeId: "cobalt",
          front: "Why does increasing the intensity of the light not increase the maximum kinetic energy of the photoelectrons?",
          back: "Each electron absorbs **one photon**, so $E_{k(max)}=hf-\\phi$ depends only on the frequency. More intensity means more photons per second, so **more** electrons per second (a larger photocurrent), but not more energetic ones.",
        },
        {
          id: uid(),
          shape: "sharp",
          themeId: "amber",
          front: "Define the Young modulus and give its unit.",
          back: "$$E=\\frac{\\text{tensile stress}}{\\text{tensile strain}}=\\frac{F/A}{\\Delta L/L}$$ The unit is the **pascal** (Pa). It is constant for a material while it obeys Hooke's law (below the limit of proportionality).",
        },
      ],
    },
    {
      id: uid(),
      subject: "Further Maths",
      title: "Complex numbers",
      cards: [
        {
          id: uid(),
          shape: "sharp",
          themeId: "indigo",
          front: "State De Moivre's theorem.",
          back: "$$(\\cos\\theta+\\mathrm{i}\\sin\\theta)^n=\\cos n\\theta+\\mathrm{i}\\sin n\\theta$$ so $z^n=r^n(\\cos n\\theta+\\mathrm{i}\\sin n\\theta)$ for integer $n$.",
        },
        {
          id: uid(),
          shape: "rounded",
          themeId: "neon",
          front: "What is the exponential form of a complex number, and what is $\\mathrm{e}^{\\mathrm{i}\\pi}$?",
          back: "$z=r\\mathrm{e}^{\\mathrm{i}\\theta}$, from Euler's formula $\\mathrm{e}^{\\mathrm{i}\\theta}=\\cos\\theta+\\mathrm{i}\\sin\\theta$. Hence $\\mathrm{e}^{\\mathrm{i}\\pi}=-1$.",
        },
        {
          id: uid(),
          shape: "tabbed",
          themeId: "emerald",
          front: "How do you find the $n$th roots of a complex number?",
          back: "Write $z=r(\\cos\\theta+\\mathrm{i}\\sin\\theta)$. Then $$z^{1/n}=r^{1/n}\\left[\\cos\\frac{\\theta+2k\\pi}{n}+\\mathrm{i}\\sin\\frac{\\theta+2k\\pi}{n}\\right],\\ k=0,1,\\dots,n-1$$ The roots are equally spaced on a circle of radius $r^{1/n}$.",
        },
      ],
    },
    {
      id: uid(),
      subject: "Computer Science",
      title: "Processors and translators",
      cards: [
        {
          id: uid(),
          shape: "rounded",
          themeId: "teal",
          front: "Name the registers used in the fetch stage and state the role of each.",
          back: "**PC**: holds the address of the next instruction. **MAR**: holds the address being accessed in memory. **MDR**: holds the instruction or data fetched from memory. **CIR**: holds the instruction currently being decoded and executed.",
        },
        {
          id: uid(),
          shape: "notched",
          themeId: "cobalt",
          front: "State the difference between RAM and ROM.",
          back: "**RAM** is volatile read/write memory that holds the programs and data currently in use. **ROM** is non-volatile, normally read-only memory that holds the start-up (bootstrap) instructions.",
        },
        {
          id: uid(),
          shape: "pill",
          themeId: "amber",
          front: "Distinguish between a compiler and an interpreter.",
          back: "A **compiler** translates the whole program into machine code before it is run, producing an executable. An **interpreter** translates and executes the program one line at a time, so errors appear as the line is reached.",
        },
      ],
    },
    {
      id: uid(),
      subject: "Economics",
      title: "Elasticity of demand",
      cards: [
        {
          id: uid(),
          shape: "rounded",
          themeId: "crimson",
          front: "State the formula for price elasticity of demand (PED) and explain how to interpret the value.",
          back: "$$\\text{PED}=\\frac{\\%\\Delta Q_d}{\\%\\Delta P}$$ If $|\\text{PED}|>1$ demand is **elastic**, if $<1$ it is **inelastic**, and if $=1$ it is **unit elastic**. The value is normally negative.",
        },
        {
          id: uid(),
          shape: "tabbed",
          themeId: "emerald",
          front: "State three determinants of price elasticity of demand.",
          back: "The availability and closeness of **substitutes**; the **proportion of income** spent on the good; whether it is a **necessity or a luxury**; the **time period** (demand is more elastic in the long run); how **narrowly the market** is defined.",
        },
        {
          id: uid(),
          shape: "sharp",
          themeId: "indigo",
          front: "How can a firm use PED when deciding whether to change its price?",
          back: "If demand is **inelastic**, raising the price **increases** total revenue. If demand is **elastic**, raising the price **reduces** total revenue, so a price cut would raise it. Firms may price discriminate between groups with different PEDs.",
        },
      ],
    },
  ];
}

function emptyDraft(shape: ShapeId = "rounded", themeId: string = "midnight"): Draft {
  return { editingId: null, front: "", back: "", frontImage: undefined, backImage: undefined, shape, themeId };
}

/* ────────────────────────────────────────────────────────────────────────────
   Helpers: maths rendering, API parsing, image compression
──────────────────────────────────────────────────────────────────────────── */

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatPlain(s: string): string {
  return escapeHtml(s)
    .replace(/^#{1,6}\s*(.*)$/gm, "<strong>$1</strong>")
    .replace(/^\s*[-*]\s+/gm, "– ")
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\n/g, "<br/>");
}

/* Placeholder for escaped dollar signs (\$) so they never open/close maths. */
const ESC_DOLLAR = "\uE000";

/* JSON-parsing a single-backslash LaTeX string turns \frac, \text, \right, \beta ...
   into control characters (form-feed, tab, carriage-return, backspace). Put them back. */
function repairControlChars(s: string): string {
  return s
    .replace(/\x0c/g, "\\f")
    .replace(/\x08/g, "\\b")
    .replace(/\x07/g, "\\a")
    .replace(/\x0b/g, "\\v")
    .replace(/\r(?=[a-zA-Z])/g, "\\r")
    .replace(
      /\t(?=(?:ext(?:bf|it|rm|sf|tt|style)?|heta|vartheta|au|an|anh|ilde|imes|o|op|riangle|herefore|frac|binom|hickapprox|hicksim|hinspace|iny)(?![a-zA-Z]))/g,
      "\\t"
    );
}

/* Re-balance { } and \left ... \right so a single missing brace never kills a whole card. */
function balanceTex(s: string): string {
  const out: string[] = [];
  const stack: Array<"{" | "L"> = [];
  const cmdRe = /\\[a-zA-Z]+/y;
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (ch === "\\") {
      cmdRe.lastIndex = i;
      const m = cmdRe.exec(s);
      if (m) {
        const cmd = m[0];
        if (cmd === "\\left") {
          stack.push("L");
          out.push(cmd);
          i += cmd.length;
          continue;
        }
        if (cmd === "\\right") {
          while (stack.length && stack[stack.length - 1] === "{") {
            out.push("}");
            stack.pop();
          }
          i += cmd.length;
          if (stack.length && stack[stack.length - 1] === "L") {
            stack.pop();
            out.push(cmd);
          } else if (i < s.length && /[[\]()|.]/.test(s[i])) {
            i += 1; /* drop an unmatched \right and its delimiter */
          }
          continue;
        }
        out.push(cmd);
        i += cmd.length;
        continue;
      }
      out.push(ch + (s[i + 1] ?? ""));
      i += 2;
      continue;
    }
    if (ch === "{") {
      stack.push("{");
      out.push(ch);
      i += 1;
      continue;
    }
    if (ch === "}") {
      if (stack.length && stack[stack.length - 1] === "{") {
        stack.pop();
        out.push(ch);
      }
      i += 1;
      continue;
    }
    out.push(ch);
    i += 1;
  }
  while (stack.length) {
    const top = stack.pop();
    out.push(top === "{" ? "}" : "\\right.");
  }
  return out.join("");
}

function repairTex(s: string, aggressive: boolean): string {
  let t = repairControlChars(s);
  /* \n + "eq" / "u" / "abla" ... came from a JSON \n escape swallowing a backslash-n command */
  t = t.replace(
    /\n(?=(?:eq|u|abla|ot|otin|i|ewline|leq|geq|less|mid|parallel|subset|supset|sim|cong|exists|prec|succ|e|ge|le)(?![a-zA-Z]))/g,
    "\\n"
  );
  if (aggressive) {
    t = t.replace(/\\\\(?=[a-zA-Z])/g, "\\"); /* double-escaped \\frac -> \frac */
    t = t.replace(/\\mathrm\s*([A-Za-z0-9])/g, "\\mathrm{$1}"); /* \mathrm X -> \mathrm{X} */
  }
  return balanceTex(t);
}

function stripLeftRight(s: string): string {
  return s.replace(/\\(?:left|right)\s*\./g, "").replace(/\\(?:left|right)(?![a-zA-Z])/g, "");
}

const TEX_PLAIN_MAP: Record<string, string> = {
  "\\rightarrow": "→",
  "\\to": "→",
  "\\leftarrow": "←",
  "\\rightleftharpoons": "⇌",
  "\\Rightarrow": "⇒",
  "\\times": "×",
  "\\cdot": "·",
  "\\pm": "±",
  "\\neq": "≠",
  "\\leq": "≤",
  "\\geq": "≥",
  "\\approx": "≈",
  "\\infty": "∞",
  "\\delta": "δ",
  "\\Delta": "Δ",
  "\\alpha": "α",
  "\\beta": "β",
  "\\gamma": "γ",
  "\\theta": "θ",
  "\\lambda": "λ",
  "\\mu": "μ",
  "\\pi": "π",
  "\\sigma": "σ",
  "\\omega": "ω",
};

/* Last-resort readable text (never red, never raw error output). */
function texToPlain(s: string): string {
  let t = s;
  Object.keys(TEX_PLAIN_MAP).forEach((k) => {
    t = t.split(k).join(TEX_PLAIN_MAP[k]);
  });
  return t
    .replace(/\\frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, "($1)/($2)")
    .replace(/\\(?:left|right)\s*\./g, "")
    .replace(/\\(?:left|right|mathrm|mathbf|mathit|text|textbf|textit|displaystyle|ce)(?![a-zA-Z])/g, "")
    .replace(/\\[,;:! ]/g, " ")
    .replace(/[{}]/g, "")
    .replace(/\\/g, "")
    .trim();
}

/* Render one maths chunk. Tries raw, then progressively repaired versions;
   if everything fails it falls back to calm plain text instead of KaTeX's red error. */
function renderMath(src: string, display: boolean): string {
  const base = src.trim();
  if (!base) return "";
  const r1 = repairTex(base, false);
  const r2 = repairTex(base, true);
  const attempts = [base, r1, r2, stripLeftRight(r2)];
  const seen = new Set<string>();
  for (const a of attempts) {
    if (!a || seen.has(a)) continue;
    seen.add(a);
    try {
      return katex.renderToString(a, {
        displayMode: display,
        throwOnError: true,
        strict: "ignore",
        output: "htmlAndMathml",
      });
    } catch {
      /* try the next repair */
    }
  }
  return '<span class="mfc-mathfail">' + escapeHtml(texToPlain(r2)) + "</span>";
}

function normalizeMath(s: string): string {
  return s
    .replace(/\\\[([\s\S]+?)\\\]/g, (_m: string, inner: string) => "$$" + inner + "$$")
    .replace(/\\\(([\s\S]+?)\\\)/g, (_m: string, inner: string) => "$" + inner + "$");
}

/* Detects LaTeX the AI forgot to wrap in $...$ (e.g. \mathrm{Co(en)_3}, \rightarrow, x^{2}). */
const BARE_LATEX =
  /(?:[A-Za-z0-9()[\]+\-=.<>|,^_]*(?:\\(?:[a-zA-Z]+|[{}])|[_^]\{[^{}]*\})(?:\{[^{}]*\}|\[[^\]]*\])*[A-Za-z0-9()[\]+\-=.<>|,^_]*)+/;

function renderPlain(seg: string): string {
  const text = seg.split(ESC_DOLLAR).join("$");
  const re = new RegExp(BARE_LATEX.source, "g");
  let out = "";
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    if (m[0].length === 0) {
      re.lastIndex += 1;
      continue;
    }
    let tex = m[0];
    let tail = "";
    const t = /[.,;:]+$/.exec(tex);
    if (t) {
      tail = t[0];
      tex = tex.slice(0, tex.length - tail.length);
    }
    if (!tex) continue;
    out += formatPlain(text.slice(last, m.index)) + renderMath(tex, false) + formatPlain(tail);
    last = m.index + m[0].length;
  }
  return out + formatPlain(text.slice(last));
}

function mathToHtml(src: string): string {
  const text = normalizeMath(repairControlChars(src || "")).replace(/\\\$/g, ESC_DOLLAR);
  const parts = text.split(/(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/g);
  return parts
    .map((p) => {
      if (p.length > 4 && p.startsWith("$$") && p.endsWith("$$")) {
        return renderMath(p.slice(2, -2).split(ESC_DOLLAR).join("\\$"), true);
      }
      if (p.length > 2 && p.startsWith("$") && p.endsWith("$") && !p.startsWith("$$")) {
        const inner = p.slice(1, -1);
        /* "$5 and $10" style prices are text, not maths */
        if (/^\s|\s$/.test(inner)) return renderPlain(p);
        return renderMath(inner.split(ESC_DOLLAR).join("\\$"), false);
      }
      return renderPlain(p);
    })
    .join("");
}

function Rich({ text, style }: { text: string; style?: React.CSSProperties }) {
  const html = useMemo(() => mathToHtml(text), [text]);
  return <div className="mfc-math" style={style} dangerouslySetInnerHTML={{ __html: html }} />;
}

function pickText(d: unknown): string | null {
  if (typeof d === "string") return d;
  if (d && typeof d === "object") {
    const o = d as Record<string, unknown>;
    for (const k of ["reply", "answer", "text", "content", "message", "response"]) {
      const v = o[k];
      if (typeof v === "string") return v;
      if (v && typeof v === "object") {
        const n = pickText(v);
        if (n) return n;
      }
    }
  }
  return null;
}

/* Strict JSON first; if the model emitted invalid escapes (\mathrm, \underline, \alpha ...),
   double those stray backslashes and try again so one bad escape never loses the card. */
function lenientJsonParse(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    /* repair below */
  }
  const fixed = raw.replace(/\\(["\\/]|u[0-9a-fA-F]{4})|\\/g, (m: string, g?: string) => (g ? m : "\\\\"));
  return JSON.parse(fixed);
}

function parseChatPayload(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  try {
    const data = lenientJsonParse(trimmed);
    return pickText(data) ?? trimmed;
  } catch {
    return trimmed;
  }
}

async function callChat(prompt: string, subject: Subject): Promise<string> {
  const res = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages: [{ role: "user", content: prompt }], subject }),
  });
  const raw = await res.text();
  if (!res.ok) throw new Error("The AI request failed (" + res.status + ").");
  const out = parseChatPayload(raw);
  if (!out) throw new Error("The AI returned an empty response.");
  return out;
}

interface ChatResult {
  text: string;
  json: unknown;
}

/* Like callChat, but also returns the parsed JSON so structured
   ExaminerResponse fields (data.questionSummary, data.finalAnswer, ...) stay accessible. */
async function callChatFull(prompt: string, subject: Subject): Promise<ChatResult> {
  const res = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages: [{ role: "user", content: prompt }], subject }),
  });
  const raw = await res.text();
  if (!res.ok) throw new Error("The AI request failed (" + res.status + ").");
  let json: unknown = null;
  try {
    json = JSON.parse(raw.trim());
  } catch {
    json = null;
  }
  const text = parseChatPayload(raw);
  if (!text && !json) throw new Error("The AI returned an empty response.");
  return { text, json };
}

function asStr(v: unknown): string {
  return typeof v === "string" ? repairControlChars(v).trim() : "";
}

function fixNewlines(s: string): string {
  return repairControlChars(s.replace(/\\n(?![a-zA-Z])/g, "\n")).trim();
}

function splitFrontBack(source: string): { front: string; back: string } | null {
  if (!source) return null;
  const cleaned = source.replace(/\*{1,2}\s*(FRONT|BACK)\s*:?\s*\*{1,2}\s*:?/gi, "$1:");
  const m = cleaned.match(/FRONT\s*:\s*([\s\S]*?)\s*BACK\s*:\s*([\s\S]*)$/i);
  if (!m) return null;
  const front = fixNewlines(m[1].replace(/^\s*["']|["']\s*$/g, ""));
  const back = fixNewlines(m[2].replace(/^\s*["']|["']\s*$/g, ""));
  return front && back ? { front, back } : null;
}

function parseCardJson(text: string): { front: string; back: string } | null {
  let s = text.replace(/```(?:json)?/gi, "").trim();
  const a = s.indexOf("{");
  const b = s.lastIndexOf("}");
  if (a === -1 || b <= a) return null;
  s = s.slice(a, b + 1);
  const repaired = s.replace(/\\(["\\/]|u[0-9a-fA-F]{4})|\\/g, (m: string, g?: string) => (g ? m : "\\\\"));
  for (const cand of [repaired, s]) {
    try {
      const o = JSON.parse(cand);
      if (o && typeof o.front === "string" && typeof o.back === "string") {
        return { front: fixNewlines(o.front), back: fixNewlines(o.back) };
      }
    } catch {
      /* try next candidate */
    }
  }
  return null;
}

/* Accepts every shape /api/chat might return:
   1. plain "FRONT: ... BACK: ..." text (in reply or any data field)
   2. legacy {"front":"...","back":"..."} JSON
   3. the structured ExaminerResponse (questionSummary -> front, finalAnswer -> back) */
function parseCardFromChat(result: ChatResult, topic: string): { front: string; back: string } | null {
  const root = (result.json && typeof result.json === "object" ? result.json : {}) as Record<string, unknown>;
  const data = (root.data && typeof root.data === "object" ? root.data : {}) as Record<string, unknown>;

  const reply = asStr(root.reply) || result.text;
  const summary = asStr(data.questionSummary);
  const finalAnswer = asStr(data.finalAnswer);
  const explanation = asStr(data.explanation);

  // 1. labelled text
  const candidates = [reply, finalAnswer, explanation, summary, [summary, finalAnswer, explanation].join("\n")];
  for (const c of candidates) {
    const hit = splitFrontBack(c);
    if (hit) return hit;
  }

  // 2. legacy raw JSON
  for (const c of [reply, finalAnswer, result.text]) {
    const hit = c ? parseCardJson(c) : null;
    if (hit) return hit;
  }

  // 3. structured examiner response mapped directly
  const back = finalAnswer || reply;
  if (back) {
    const front = summary || "Explain: " + topic;
    return { front: fixNewlines(front), back: fixNewlines(back) };
  }
  return null;
}

function compressImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read that file."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("That file is not a valid image."));
      img.onload = () => {
        const max = 560;
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas is not supported in this browser."));
          return;
        }
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", 0.75));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

/* ────────────────────────────────────────────────────────────────────────────
   Monochrome SVG icons
──────────────────────────────────────────────────────────────────────────── */

const ICONS: Record<IconName, React.ReactNode> = {
  plus: <path d="M12 5v14M5 12h14" />,
  arrowLeft: <path d="M19 12H5M11 6l-6 6 6 6" />,
  play: <path d="M8 5.5l11 6.5-11 6.5z" />,
  edit: <path d="M4 20h4L18.5 9.5l-4-4L4 16v4zM13 7l4 4" />,
  trash: <path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12M10 11v5M14 11v5" />,
  image: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <circle cx="9" cy="10" r="1.5" />
      <path d="M4 17l5-5 4 4 3-3 4 4" />
    </>
  ),
  generate: <path d="M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h4" />,
  book: <path d="M3 5h6a3 3 0 013 3v12a2 2 0 00-2-2H3zM21 5h-6a3 3 0 00-3 3v12a2 2 0 012-2h7z" />,
  check: <path d="M5 12.5l4.5 4.5L19 7" />,
  cross: <path d="M6 6l12 12M18 6L6 18" />,
  restart: <path d="M20 12a8 8 0 11-3-6.2M20 4v5h-5" />,
};

function Icon({ name, size = 15 }: { name: IconName; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{ flexShrink: 0, display: "block" }}
    >
      {ICONS[name]}
    </svg>
  );
}

/* ────────────────────────────────────────────────────────────────────────────
   Style helpers
──────────────────────────────────────────────────────────────────────────── */

function btn(variant: "primary" | "ghost" | "danger" | "green" | "red" = "ghost", extra?: React.CSSProperties): React.CSSProperties {
  // Soft pills with a tinted fill, like the rest of the app: no outlines unless a state needs one.
  const base: React.CSSProperties = {
    border: "1px solid transparent",
    borderRadius: 999,
    padding: "9px 18px",
    fontSize: 14,
    fontWeight: 600,
    cursor: "pointer",
    fontFamily: "inherit",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    minHeight: 40,
    color: "var(--m-heading)",
    background: "var(--m-track)",
    lineHeight: 1.2,
  };
  if (variant === "primary") {
    Object.assign(base, { background: "rgb(var(--m-primary-rgb))", color: "#FFFFFF", fontWeight: 700 });
  } else if (variant === "danger") {
    Object.assign(base, { background: "var(--m-bad-bg)", color: C.redInk });
  } else if (variant === "green") {
    Object.assign(base, { background: "var(--m-good-bg)", color: C.greenInk });
  } else if (variant === "red") {
    Object.assign(base, { background: "var(--m-bad-bg)", color: C.redInk });
  }
  return { ...base, ...extra };
}

const inputStyle: React.CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  background: C.bg,
  border: "1px solid var(--m-field)",
  borderRadius: 14,
  color: C.text,
  padding: "10px 12px",
  fontSize: 14,
  fontFamily: "inherit",
  outline: "none",
};

const labelStyle: React.CSSProperties = {
  display: "block",
  fontSize: 11,
  fontWeight: 600,
  letterSpacing: ".08em",
  textTransform: "uppercase",
  color: C.dim,
  marginBottom: 8,
};

const panelStyle: React.CSSProperties = {
  background: C.panel,
  border: "none",
  borderRadius: 24,
  padding: 22,
};

function faceShape(shape: ShapeId, t: CardTheme): React.CSSProperties {
  const base: React.CSSProperties = {
    background: t.bg,
    color: t.text,
    border: "1px solid " + t.border,
    boxSizing: "border-box",
  };
  switch (shape) {
    case "sharp":
      return {
        ...base,
        borderRadius: 3,
        boxShadow: "inset 0 0 0 5px " + t.bg + ", inset 0 0 0 6px " + t.border,
      };
    case "notched":
      return {
        ...base,
        borderRadius: 6,
        clipPath: "polygon(0 0, calc(100% - 44px) 0, 100% 44px, 100% 100%, 0 100%)",
      };
    case "pill":
      return { ...base, borderRadius: 36 };
    case "tabbed":
      return { ...base, borderRadius: "3px 16px 16px 16px" };
    default:
      return { ...base, borderRadius: 16 };
  }
}

function miniShape(shape: ShapeId, t: CardTheme): React.CSSProperties {
  const base: React.CSSProperties = {
    width: 46,
    height: 30,
    background: t.bg,
    border: "1px solid " + t.border,
    boxSizing: "border-box",
    position: "relative",
  };
  switch (shape) {
    case "sharp":
      return { ...base, borderRadius: 2, boxShadow: "inset 0 0 0 2px " + t.bg + ", inset 0 0 0 3px " + t.border };
    case "notched":
      return { ...base, borderRadius: 3, clipPath: "polygon(0 0, calc(100% - 11px) 0, 100% 11px, 100% 100%, 0 100%)" };
    case "pill":
      return { ...base, borderRadius: 16 };
    case "tabbed":
      return { ...base, borderRadius: "2px 6px 6px 6px" };
    default:
      return { ...base, borderRadius: 8 };
  }
}

/* ────────────────────────────────────────────────────────────────────────────
   Card face + flip card
──────────────────────────────────────────────────────────────────────────── */

type CardLike = Pick<Card, "front" | "back" | "frontImage" | "backImage" | "shape" | "themeId">;

function CardFace({
  card,
  side,
  typed,
  style,
}: {
  card: CardLike;
  side: "front" | "back";
  typed?: string;
  style?: React.CSSProperties;
}) {
  const t = getTheme(card.themeId);
  const text = side === "front" ? card.front : card.back;
  const image = side === "front" ? card.frontImage : card.backImage;
  const pad = card.shape === "pill" ? "30px 48px" : card.shape === "sharp" ? "24px 28px" : "22px 26px";
  const hasTyped = side === "back" && !!typed && typed.trim().length > 0;
  const empty = !text && !image;

  return (
    <div
      style={{
        ...faceShape(card.shape, t),
        position: "relative",
        display: "flex",
        flexDirection: "column",
        padding: pad,
        ...style,
      }}
    >
      {card.shape === "tabbed" && (
        <div
          style={{
            position: "absolute",
            top: -27,
            left: 22,
            height: 27,
            minWidth: 108,
            padding: "0 16px",
            boxSizing: "border-box",
            background: t.bg,
            border: "1px solid " + t.border,
            borderBottom: "none",
            color: t.accent,
            borderRadius: "8px 8px 0 0",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 10.5,
            fontWeight: 600,
            letterSpacing: ".16em",
          }}
        >
          {side === "front" ? "FRONT" : "BACK"}
        </div>
      )}
      {card.shape === "notched" && (
        <div
          style={{
            position: "absolute",
            top: 0,
            right: 0,
            width: 44,
            height: 44,
            background: t.border,
            clipPath: "polygon(0 0, 100% 100%, 0 100%)",
          }}
        />
      )}
      <div style={{ fontSize: 10.5, letterSpacing: ".16em", fontWeight: 600, color: t.accent, textTransform: "uppercase" }}>
        {side === "front" ? "Question" : "Answer"}
      </div>
      <div style={{ flex: 1, minHeight: 0, overflowY: "auto", display: "flex", flexDirection: "column", marginTop: 8 }}>
        <div style={{ margin: "auto", width: "100%", textAlign: "center" }}>
          {image && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={image}
              alt={side === "front" ? "Question illustration" : "Answer illustration"}
              style={{ maxWidth: "100%", maxHeight: 150, borderRadius: 8, marginBottom: 10, objectFit: "contain" }}
            />
          )}
          {hasTyped && (
            <div
              style={{
                textAlign: "left",
                border: "1px dashed " + t.border,
                background: "rgba(128,128,128,.10)",
                borderRadius: 8,
                padding: "8px 12px",
                marginBottom: 12,
              }}
            >
              <div style={{ fontSize: 10, letterSpacing: ".14em", fontWeight: 600, color: t.accent }}>YOUR ANSWER</div>
              <Rich text={typed as string} style={{ fontSize: 14, lineHeight: 1.45, marginTop: 3 }} />
            </div>
          )}
          {hasTyped && (
            <div style={{ fontSize: 10, letterSpacing: ".14em", fontWeight: 600, color: t.accent, marginBottom: 4 }}>
              OFFICIAL ANSWER
            </div>
          )}
          {text ? (
            <Rich text={text} style={{ fontSize: 17, lineHeight: 1.55 }} />
          ) : empty ? (
            <div style={{ opacity: 0.55, fontSize: 14 }}>Nothing here yet</div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function FlipCard({
  card,
  flipped,
  onFlip,
  typed,
  height,
}: {
  card: Card;
  flipped: boolean;
  onFlip: () => void;
  typed: string;
  height: number;
}) {
  const hidden: React.CSSProperties = {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backfaceVisibility: "hidden",
    WebkitBackfaceVisibility: "hidden",
  };
  return (
    <div style={{ perspective: "1400px", width: "100%", marginTop: card.shape === "tabbed" ? 30 : 0 }}>
      <div
        onClick={onFlip}
        role="button"
        tabIndex={0}
        aria-pressed={flipped}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onFlip();
          }
        }}
        // A screen reader hears the face currently showing, then "flip" tells it how to turn the card.
        aria-label={`${flipped ? "Answer" : "Question"}: ${toSpeakable(flipped ? card.back : card.front)}. Press to flip.`}
        style={{
          position: "relative",
          height,
          transformStyle: "preserve-3d",
          transition: "transform 480ms cubic-bezier(.4,.1,.2,1)",
          transform: flipped ? "rotateY(180deg)" : "rotateY(0deg)",
          cursor: "pointer",
        }}
      >
        <CardFace card={card} side="front" style={hidden} />
        <CardFace card={card} side="back" typed={typed} style={{ ...hidden, transform: "rotateY(180deg)" }} />
      </div>
    </div>
  );
}

/* ────────────────────────────────────────────────────────────────────────────
   Tutor avatar (flat matte vector, chest-up, no gradients / outlines / glints)
──────────────────────────────────────────────────────────────────────────── */

function TutorAvatar() {
  return (
    <div
      style={{
        width: 68,
        height: 68,
        flexShrink: 0,
        borderRadius: 14,
        overflow: "hidden",
        border: "1px solid " + C.line2,
        background: "#1A2650",
        boxSizing: "border-box",
      }}
      aria-label="AI tutor"
      role="img"
    >
      <svg width="68" height="68" viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" style={{ display: "block" }}>
        <rect width="64" height="64" fill="#1A2650" />

        {/* navy V-neck jumper, cropped at the chest */}
        <path d="M3 64 C3 52 17 46 32 46 C47 46 61 52 61 64 Z" fill="#1E3A8A" />
        <path d="M3 64 C3 58 6 54.5 10 52 L10 64 Z" fill="#1E2D6B" />
        <path d="M61 64 C61 58 58 54.5 54 52 L54 64 Z" fill="#1E2D6B" />

        {/* neck */}
        <path d="M26.5 36 H37.5 V47 Q32 50 26.5 47 Z" fill="#D2A37E" />

        {/* sky-blue shirt visible through the V */}
        <polygon points="22.5,46 32,60.5 41.5,46 32,49.5" fill="#7A92F0" />

        {/* collar points */}
        <polygon points="20.5,44.5 32,56 26,59 17.5,49" fill="#A9BAFF" />
        <polygon points="43.5,44.5 32,56 38,59 46.5,49" fill="#A9BAFF" />

        {/* ears */}
        <circle cx="18.2" cy="29" r="3.2" fill="#C6926B" />
        <circle cx="45.8" cy="29" r="3.2" fill="#C6926B" />

        {/* face */}
        <path
          d="M18.5 24 C18.5 14 24 10 32 10 C40 10 45.5 14 45.5 24 L45.5 30 C45.5 38 39 43.5 32 43.5 C25 43.5 18.5 38 18.5 30 Z"
          fill="#D2A37E"
        />

        {/* short tight curly hair: cap + sculpted curl edge */}
        <path
          d="M17.6 27.5 C15 16 21.5 6.6 32 6.6 C42.5 6.6 49 16 46.4 27.5 C46 23 44.2 19.4 41.2 17.6 C37 19.6 27 19.6 22.8 17.6 C19.8 19.4 18 23 17.6 27.5 Z"
          fill="#141E3D"
        />
        <g fill="#141E3D">
          <circle cx="22.6" cy="18.2" r="2.7" />
          <circle cx="27.2" cy="19" r="2.7" />
          <circle cx="32" cy="19.2" r="2.7" />
          <circle cx="36.8" cy="19" r="2.7" />
          <circle cx="41.4" cy="18.2" r="2.7" />
          <circle cx="19.2" cy="22" r="2.3" />
          <circle cx="44.8" cy="22" r="2.3" />
          <circle cx="23" cy="9.8" r="3.2" />
          <circle cx="28.6" cy="7.6" r="3.2" />
          <circle cx="35.4" cy="7.6" r="3.2" />
          <circle cx="41" cy="9.8" r="3.2" />
          <circle cx="19.6" cy="14.8" r="3" />
          <circle cx="44.4" cy="14.8" r="3" />
        </g>

        {/* matte-black rounded rectangular sunglasses */}
        <rect x="18.2" y="26" width="2.6" height="1.5" rx="0.7" fill="#0B1226" />
        <rect x="43.2" y="26" width="2.6" height="1.5" rx="0.7" fill="#0B1226" />
        <rect x="20.2" y="24.4" width="11" height="7.6" rx="2.6" fill="#0B1226" />
        <rect x="32.8" y="24.4" width="11" height="7.6" rx="2.6" fill="#0B1226" />
        <rect x="30.6" y="26.4" width="2.8" height="1.7" rx="0.8" fill="#0B1226" />

        {/* calm closed lips, no nose */}
        <path d="M28.6 37.2 Q32 38.6 35.4 37.2 Q32 39.6 28.6 37.2 Z" fill="#9F6B53" />
      </svg>
    </div>
  );
}

/* ────────────────────────────────────────────────────────────────────────────
   Image picker
──────────────────────────────────────────────────────────────────────────── */

function ImagePicker({
  label,
  value,
  onChange,
  onError,
}: {
  label: string;
  value?: string;
  onChange: (v: string | undefined) => void;
  onError: (msg: string) => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginTop: 10 }}>
      <input
        ref={ref}
        type="file"
        accept="image/*"
        style={{ display: "none" }}
        onChange={async (e) => {
          const f = e.target.files && e.target.files[0];
          e.target.value = "";
          if (!f) return;
          try {
            onError("");
            onChange(await compressImage(f));
          } catch (err) {
            onError(err instanceof Error ? err.message : "Image upload failed.");
          }
        }}
      />
      <button type="button" className="mfc-btn" style={btn("ghost", { padding: "7px 12px", fontSize: 12.5 })} onClick={() => ref.current?.click()}>
        <Icon name="image" size={14} />
        {value ? "Replace" : "Upload"} {label} Image
      </button>
      {value && (
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={value} alt={label + " thumbnail"} style={{ height: 40, width: 40, objectFit: "cover", borderRadius: 6, border: "1px solid " + C.line2 }} />
          <button type="button" className="mfc-btn" style={btn("danger", { padding: "6px 10px", fontSize: 12 })} onClick={() => onChange(undefined)}>
            <Icon name="cross" size={12} />
            Remove
          </button>
        </div>
      )}
    </div>
  );
}

/* ────────────────────────────────────────────────────────────────────────────
   Pile stack
──────────────────────────────────────────────────────────────────────────── */

function PileStack({ count, color, label, icon }: { count: number; color: string; label: string; icon: IconName }) {
  const layers = Math.min(count, 3);
  return (
    <div style={{ width: 92, textAlign: "center", flexShrink: 0 }}>
      <div style={{ position: "relative", height: 78, width: 64, margin: "0 auto" }}>
        {Array.from({ length: Math.max(layers, 1) }).map((_, i) => (
          <div
            key={i}
            style={{
              position: "absolute",
              left: i * 3,
              top: 14 - i * 5,
              width: 56,
              height: 56,
              borderRadius: 10,
              border: "1px " + (count === 0 ? "dashed " : "solid ") + color,
              background: count === 0 ? "transparent" : C.panel2,
              opacity: count === 0 ? 0.4 : 1,
              boxSizing: "border-box",
            }}
          />
        ))}
        <div
          style={{
            position: "absolute",
            left: 0,
            top: 14,
            width: 56,
            height: 56,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 20,
            fontWeight: 600,
            color,
          }}
        >
          {count}
        </div>
      </div>
      <div style={{ fontSize: 11.5, fontWeight: 500, color, marginTop: 4, display: "inline-flex", alignItems: "center", gap: 5 }}>
        <Icon name={icon} size={12} />
        {label}
      </div>
    </div>
  );
}

/* ────────────────────────────────────────────────────────────────────────────
   Main component
──────────────────────────────────────────────────────────────────────────── */

export function FlashcardsGame({ onClose, embedded = false, course }: FlashcardsGameProps) {
  const [decks, setDecks] = useState<Deck[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [subject, setSubject] = useState<Subject>(course ?? "Biology");
  const [view, setView] = useState<ViewId>("decks");
  const [storageWarning, setStorageWarning] = useState("");

  // editor
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [draft, setDraft] = useState<Draft>(emptyDraft());
  const [previewSide, setPreviewSide] = useState<"front" | "back">("front");
  const [aiTopic, setAiTopic] = useState("");
  const [aiStatus, setAiStatus] = useState<"idle" | "loading" | "error">("idle");
  const [aiError, setAiError] = useState("");
  const [imgError, setImgError] = useState("");
  const [formError, setFormError] = useState("");

  // study
  const [study, setStudy] = useState<StudyState | null>(null);
  // changing course in the app header switches the decks, and leaves any study session or editor
  useEffect(() => {
    if (!course) return;
    setSubject(course);
    setView("decks");
    setStudy(null);
    setEditor(null);
  }, [course]);
  const [flipped, setFlipped] = useState(false);
  const [typed, setTyped] = useState("");
  const [exiting, setExiting] = useState<"mastered" | "review" | null>(null);
  const [explain, setExplain] = useState<{ status: "idle" | "loading" | "done" | "error"; text: string }>({
    status: "idle",
    text: "",
  });

  const exitingRef = useRef<"mastered" | "review" | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const explainToken = useRef(0);

  /* Load + seed */
  useEffect(() => {
    let loaded: Deck[] | null = null;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (
          Array.isArray(parsed) &&
          parsed.every(
            (d) =>
              d &&
              typeof d.id === "string" &&
              typeof d.title === "string" &&
              SUBJECTS.includes(d.subject) &&
              Array.isArray(d.cards)
          )
        ) {
          loaded = parsed as Deck[];
        }
      }
    } catch {
      loaded = null;
    }
    // Subjects added after a student first used the app get their starter deck once.
    // The "offered" list stops a deleted starter deck from coming back.
    const OFFERED_KEY = "mobic_flashcard_offered_v1";
    let offered: string[] = [];
    try {
      const raw = window.localStorage.getItem(OFFERED_KEY);
      if (raw) offered = JSON.parse(raw) as string[];
    } catch {
      offered = [];
    }
    let initial = loaded ?? makeSeed();
    if (loaded) {
      // Existing students: offer starter decks only for the four newer subjects.
      const fresh = makeSeed().filter(
        (d) => ["Physics", "Further Maths", "Computer Science", "Economics"].includes(d.subject) && !offered.includes(d.subject),
      );
      initial = [...loaded, ...fresh.filter((d) => !loaded!.some((x) => x.subject === d.subject))];
    }
    setDecks(initial);
    setHydrated(true);
  }, []);

  /* Persist */
  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(decks));
      // Only now that the merged list is saved do we record that every subject's starter deck has been offered.
      window.localStorage.setItem("mobic_flashcard_offered_v1", JSON.stringify(SUBJECTS));
      setStorageWarning("");
    } catch {
      setStorageWarning("Storage is full. Your latest changes could not be saved. Remove images or delete a deck.");
    }
  }, [decks, hydrated]);

  /* Cleanup timers */
  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  /* Space to flip */
  const studyActive = view === "study" && !!study && study.index < study.queue.length;
  useEffect(() => {
    if (!studyActive) return;
    const isTyping = (t: EventTarget | null) => {
      const el = t as HTMLElement | null;
      return !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable);
    };
    const down = (e: KeyboardEvent) => {
      if (e.code !== "Space" || isTyping(e.target)) return;
      e.preventDefault();
      if (!exitingRef.current) setFlipped((f) => !f);
    };
    const up = (e: KeyboardEvent) => {
      if (e.code !== "Space" || isTyping(e.target)) return;
      e.preventDefault();
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, [studyActive]);

  /* Derived */
  const counts = useMemo(() => {
    const out = {} as Record<Subject, { decks: number; cards: number }>;
    SUBJECTS.forEach((s) => {
      const ds = decks.filter((d) => d.subject === s);
      out[s] = { decks: ds.length, cards: ds.reduce((n, d) => n + d.cards.length, 0) };
    });
    return out;
  }, [decks]);

  const subjectDecks = decks.filter((d) => d.subject === subject);

  /* ── Deck actions ── */

  const openNewDeck = () => {
    setEditor({ deckId: null, subject, title: "", cards: [] });
    setDraft(emptyDraft());
    setAiTopic("");
    setAiStatus("idle");
    setAiError("");
    setImgError("");
    setFormError("");
    setPreviewSide("front");
    setView("editor");
  };

  const openEditDeck = (deck: Deck) => {
    const last = deck.cards[deck.cards.length - 1];
    setEditor({ deckId: deck.id, subject: deck.subject, title: deck.title, cards: [...deck.cards] });
    setDraft(emptyDraft(last?.shape ?? "rounded", last?.themeId ?? "midnight"));
    setAiTopic("");
    setAiStatus("idle");
    setAiError("");
    setImgError("");
    setFormError("");
    setPreviewSide("front");
    setView("editor");
  };

  const deleteDeck = (deck: Deck) => {
    if (window.confirm('Delete deck "' + deck.title + '" and its ' + deck.cards.length + " cards?")) {
      setDecks((ds) => ds.filter((d) => d.id !== deck.id));
    }
  };

  /* ── Editor actions ── */

  const draftValid = (d: Draft) => !!(d.front.trim() || d.frontImage) && !!(d.back.trim() || d.backImage);

  const draftToCard = (d: Draft): Card => ({
    id: d.editingId ?? uid(),
    front: d.front.trim(),
    back: d.back.trim(),
    frontImage: d.frontImage,
    backImage: d.backImage,
    shape: d.shape,
    themeId: d.themeId,
  });

  const mergeCard = (cards: Card[], card: Card): Card[] =>
    cards.some((c) => c.id === card.id) ? cards.map((c) => (c.id === card.id ? card : c)) : [...cards, card];

  const addOrUpdateCard = () => {
    if (!editor) return;
    if (!draftValid(draft)) {
      setFormError("Add something to both the Front and the Back (text or an image) first.");
      return;
    }
    setFormError("");
    setEditor({ ...editor, cards: mergeCard(editor.cards, draftToCard(draft)) });
    setDraft(emptyDraft(draft.shape, draft.themeId));
    setPreviewSide("front");
  };

  const saveDeck = () => {
    if (!editor) return;
    let cards = editor.cards;
    if (draftValid(draft)) cards = mergeCard(cards, draftToCard(draft));
    const title = editor.title.trim() || "Untitled Deck";
    if (editor.deckId) {
      setDecks((ds) => ds.map((d) => (d.id === editor.deckId ? { ...d, title, subject: editor.subject, cards } : d)));
    } else {
      setDecks((ds) => [...ds, { id: uid(), subject: editor.subject, title, cards }]);
    }
    setSubject(editor.subject);
    setEditor(null);
    setView("decks");
  };

  const cancelEditor = () => {
    setEditor(null);
    setView("decks");
  };

  const generateWithAI = async () => {
    if (!editor || !aiTopic.trim() || aiStatus === "loading") return;
    setAiStatus("loading");
    setAiError("");
    const topic = aiTopic.trim();
    const prompt =
      "You are an expert UK A-Level " +
      editor.subject +
      " teacher. Write ONE high-quality revision flashcard on this topic: \"" +
      topic +
      "\".\n" +
      "Put the entire flashcard in your reply / final answer text using exactly these two plain labels and nothing else:\n" +
      "FRONT: <a concise exam-style question>\n" +
      "BACK: <a precise mark-scheme style answer, maximum about 70 words>\n" +
      "Do not add any introduction, commentary, or extra sections. " +
      "Wrap ALL maths and chemical formulae in dollar signs: $...$ for inline and $$...$$ for display. " +
      "Every LaTeX brace must be closed, and avoid \\left and \\right. " +
      "Write complexes like $[\\text{Co(en)}_3]^{3+}$ and equations with \\ce{} such as $\\ce{H2O}$.";
    try {
      const result = await callChatFull(prompt, editor.subject);
      const parsed = parseCardFromChat(result, topic);
      if (!parsed) throw new Error("Couldn't read the AI's card. Try rephrasing the topic.");
      setDraft((d) => ({ ...d, front: parsed.front, back: parsed.back }));
      setPreviewSide("front");
      setAiStatus("idle");
    } catch (e) {
      setAiStatus("error");
      setAiError(e instanceof Error ? e.message : "Something went wrong generating the card.");
    }
  };

  /* ── Study actions ── */

  const resetCardState = () => {
    explainToken.current += 1;
    setFlipped(false);
    setTyped("");
    setExplain({ status: "idle", text: "" });
    exitingRef.current = null;
    setExiting(null);
  };

  const beginRound = (base: StudyState, queue: Card[]) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    resetCardState();
    setStudy({ ...base, queue, index: 0, mastered: [], review: [] });
    setView("study");
  };

  const startStudy = (deck: Deck) => {
    if (deck.cards.length === 0) return;
    beginRound(
      { deckId: deck.id, title: deck.title, subject: deck.subject, all: deck.cards, queue: [], index: 0, mastered: [], review: [] },
      deck.cards
    );
  };

  const sortCard = (kind: "mastered" | "review") => {
    if (!study || exitingRef.current) return;
    const card = study.queue[study.index];
    if (!card) return;
    exitingRef.current = kind;
    setExiting(kind);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      setStudy((s) =>
        s
          ? {
              ...s,
              index: s.index + 1,
              mastered: kind === "mastered" ? [...s.mastered, card] : s.mastered,
              review: kind === "review" ? [...s.review, card] : s.review,
            }
          : s
      );
      resetCardState();
    }, 380);
  };

  const explainCard = async () => {
    if (!study) return;
    const card = study.queue[study.index];
    if (!card || explain.status === "loading") return;
    const token = ++explainToken.current;
    setExplain({ status: "loading", text: "" });
    const prompt =
      "You are an expert, friendly UK A-Level " +
      study.subject +
      " tutor. Explain this flashcard step by step in mark-scheme style: the key points that earn marks, a common mistake to avoid, and a short worked example if relevant. " +
      "Wrap ALL maths and chemical formulae in $...$ (inline) or $$...$$ (display) and close every LaTeX brace. Keep it under 220 words.\n\n" +
      "FRONT (question): " +
      (card.front || "(image only)") +
      (card.frontImage ? " [the front also includes an image]" : "") +
      "\nBACK (answer): " +
      (card.back || "(image only)") +
      (card.backImage ? " [the back also includes an image]" : "") +
      "\nSUBJECT: " +
      study.subject;
    try {
      const reply = await callChat(prompt, study.subject);
      if (token !== explainToken.current) return;
      setExplain({ status: "done", text: reply });
    } catch (e) {
      if (token !== explainToken.current) return;
      setExplain({ status: "error", text: e instanceof Error ? e.message : "Could not reach the tutor." });
    }
  };

  const backToDecks = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    resetCardState();
    setStudy(null);
    setView("decks");
  };

  /* ────────────────────────────────────────────────────────────────────────
     Render: header
  ──────────────────────────────────────────────────────────────────────── */

  const header = (
    <div
      style={{
        background: embedded ? "transparent" : C.panel,
        borderBottom: embedded ? "none" : "1px solid " + C.line,
        padding: embedded ? "0 0 8px" : "12px 20px",
        display: "flex",
        alignItems: "center",
        gap: 14,
        flexWrap: "wrap",
      }}
    >
      {!embedded && <div style={{ display: "flex", alignItems: "center", gap: 10, marginRight: 6 }}>
        <div
          style={{
            width: 28,
            height: 28,
            borderRadius: 7,
            background: C.panel2,
            border: "1px solid " + C.line2,
            color: C.text,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontWeight: 600,
            fontSize: 14,
          }}
        >
          M
        </div>
        <div style={{ fontSize: 15, fontWeight: 600, letterSpacing: "-.01em" }}>Mobic Flashcards</div>
      </div>}

      <div style={{ display: embedded && course ? "none" : "flex", gap: 6, flexWrap: "wrap", flex: 1 }}>
        {SUBJECTS.map((s) => {
          const active = s === subject && view === "decks";
          return (
            <button
              key={s}
              type="button"
              className="mfc-btn"
              onClick={() => {
                setSubject(s);
                if (view === "study") backToDecks();
                else if (view === "editor") cancelEditor();
              }}
              style={{
                ...btn("ghost"),
                padding: "7px 12px",
                background: active ? C.panel2 : "transparent",
                border: "1px solid " + (active ? C.line2 : C.line),
                color: active ? C.text : C.muted,
              }}
            >
              <span style={{ width: 7, height: 7, borderRadius: 4, background: SUBJECT_COLOR[s], display: "inline-block" }} />
              {s}
              <span style={{ fontSize: 11.5, fontWeight: 400, color: C.dim }}>
                {counts[s].decks} deck{counts[s].decks === 1 ? "" : "s"}, {counts[s].cards} card{counts[s].cards === 1 ? "" : "s"}
              </span>
            </button>
          );
        })}
      </div>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {(view === "decks" || !embedded) && (
          <button type="button" className="mfc-btn" style={btn("primary")} onClick={openNewDeck}>
            <Icon name="plus" size={14} />
            New Deck
          </button>
        )}
        {!embedded && (
          <button type="button" className="mfc-btn" style={btn("ghost")} onClick={() => onClose?.()}>
            <Icon name="arrowLeft" size={14} />
            Back to Mobic AI
          </button>
        )}
      </div>
    </div>
  );

  /* ────────────────────────────────────────────────────────────────────────
     Render: deck list
  ──────────────────────────────────────────────────────────────────────── */

  const decksView = (
    <div style={{ maxWidth: embedded ? "none" : 1080, margin: embedded ? 0 : "0 auto", padding: embedded ? "8px 0 60px" : "28px 20px 60px" }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: 12, marginBottom: 14, flexWrap: "wrap" }}>
        {!embedded && <h2 style={{ margin: 0, fontSize: 21, fontWeight: 600, letterSpacing: "-.015em", color: C.text }}>{subject}</h2>}
        <span style={{ color: C.dim, fontSize: 13.5 }}>
          {counts[subject].decks} deck{counts[subject].decks === 1 ? "" : "s"} · {counts[subject].cards} card{counts[subject].cards === 1 ? "" : "s"}
        </span>
      </div>

      {storageWarning && (
        <div style={{ ...panelStyle, borderColor: "var(--m-bad-border)", color: C.redInk, marginBottom: 16, padding: 12, fontSize: 13.5 }}>
          {storageWarning}
        </div>
      )}

      {hydrated && subjectDecks.length === 0 && (
        <div style={{ ...panelStyle, textAlign: "center", padding: 40 }}>
          <div style={{ fontSize: 17, fontWeight: 600, marginBottom: 6 }}>No {subject} decks yet</div>
          <div style={{ color: C.muted, marginBottom: 18, fontSize: 14 }}>Create a topic deck and add cards manually or with the AI generator.</div>
          <button type="button" className="mfc-btn" style={btn("primary")} onClick={openNewDeck}>
            <Icon name="plus" size={14} />
            New {subject} Deck
          </button>
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(340px, 1fr))", gap: 14 }}>
        {subjectDecks.map((deck) => (
          <div key={deck.id} style={{ ...panelStyle, display: "flex", flexDirection: "column", gap: 14 }}>
            <div>
              <div style={{ fontSize: 16, fontWeight: 600, lineHeight: 1.3, letterSpacing: "-.01em" }}>{deck.title}</div>
              <div style={{ color: C.dim, fontSize: 13, marginTop: 4 }}>
                {deck.cards.length} card{deck.cards.length === 1 ? "" : "s"}
              </div>
            </div>
            <div style={{ display: "flex", gap: 6 }}>
              {deck.cards.slice(0, 6).map((c) => {
                const t = getTheme(c.themeId);
                return <div key={c.id} aria-hidden="true" style={{ width: 26, height: 17, borderRadius: 5, background: t.bg, border: "1px solid " + t.border, boxSizing: "border-box" }} />;
              })}
            </div>
            <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: "auto" }}>
              <button
                type="button"
                className="mfc-btn"
                disabled={deck.cards.length === 0}
                style={btn("primary", { opacity: deck.cards.length === 0 ? 0.4 : 1, cursor: deck.cards.length === 0 ? "not-allowed" : "pointer" })}
                onClick={() => startStudy(deck)}
              >
                <Icon name="play" size={13} />
                Study Deck
              </button>
              <button type="button" className="mfc-btn" style={btn("ghost")} onClick={() => openEditDeck(deck)}>
                <Icon name="edit" size={14} />
                Edit cards
              </button>
              <button
                type="button"
                className="mfc-btn"
                aria-label={"Delete deck " + deck.title}
                title="Delete deck"
                style={btn("danger", { marginLeft: "auto", padding: "0 12px", minWidth: 40 })}
                onClick={() => deleteDeck(deck)}
              >
                <Icon name="trash" size={15} />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  /* ────────────────────────────────────────────────────────────────────────
     Render: editor / deck studio
  ──────────────────────────────────────────────────────────────────────── */

  const editorView = editor ? (
    <div style={{ maxWidth: embedded ? "none" : 1180, margin: embedded ? 0 : "0 auto", padding: embedded ? "8px 0 70px" : "28px 20px 70px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 18, flexWrap: "wrap" }}>
        <h2 style={{ margin: 0, fontSize: 21, fontWeight: 600, letterSpacing: "-.015em" }}>{editor.deckId ? "Edit Deck" : "New Deck"}</h2>
        <span style={{ color: C.dim, fontSize: 13.5 }}>Deck Studio</span>
        <div style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
          <button type="button" className="mfc-btn" style={btn("ghost")} onClick={cancelEditor}>
            Cancel
          </button>
          <button type="button" className="mfc-btn" style={btn("primary")} onClick={saveDeck}>
            <Icon name="check" size={14} />
            Save Deck
          </button>
        </div>
      </div>

      <div className="mfc-grid2">
        {/* LEFT: form */}
        <div style={{ display: "flex", flexDirection: "column", gap: 14, minWidth: 0 }}>
          <div style={panelStyle}>
            <label style={labelStyle}>Deck Title</label>
            <input
              className="mfc-input"
              style={inputStyle}
              value={editor.title}
              placeholder="e.g. Biological Molecules"
              onChange={(e) => setEditor({ ...editor, title: e.target.value })}
            />
            <label style={{ ...labelStyle, marginTop: 16 }}>Subject Bank</label>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {SUBJECTS.map((s) => (
                <button
                  key={s}
                  type="button"
                  className="mfc-btn"
                  onClick={() => setEditor({ ...editor, subject: s })}
                  style={btn("ghost", {
                    padding: "7px 12px",
                    border: "1px solid " + (editor.subject === s ? C.line2 : C.line),
                    background: editor.subject === s ? C.panel3 : "transparent",
                    color: editor.subject === s ? C.text : C.muted,
                  })}
                >
                  <span style={{ width: 7, height: 7, borderRadius: 4, background: SUBJECT_COLOR[s], display: "inline-block" }} />
                  {s}
                </button>
              ))}
            </div>
          </div>

          {/* AI generator */}
          <div style={panelStyle}>
            <label style={labelStyle}>AI Card Generator</label>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <input
                className="mfc-input"
                style={{ ...inputStyle, flex: 1, minWidth: 200 }}
                value={aiTopic}
                placeholder="e.g. SN2 mechanism stereochemistry & nucleophile..."
                onChange={(e) => setAiTopic(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") generateWithAI();
                }}
              />
              <button
                type="button"
                className="mfc-btn"
                disabled={aiStatus === "loading" || !aiTopic.trim()}
                style={btn("primary", { opacity: aiStatus === "loading" || !aiTopic.trim() ? 0.45 : 1 })}
                onClick={generateWithAI}
              >
                <Icon name="generate" size={14} />
                {aiStatus === "loading" ? "Generating..." : "Generate Both Sides"}
              </button>
            </div>
            {aiStatus === "error" && <div style={{ color: C.redInk, fontSize: 13, marginTop: 8 }}>{aiError}</div>}
            <div style={{ color: C.dim, fontSize: 12.5, marginTop: 10 }}>
              Fills both sides in the {editor.subject} bank. Adjust anything, then add it to the deck.
            </div>
          </div>

          {/* Shape + colour */}
          <div style={panelStyle}>
            <label style={labelStyle}>Card Shape</label>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {SHAPES.map((s) => {
                const active = draft.shape === s.id;
                const t = getTheme(draft.themeId);
                return (
                  <button
                    key={s.id}
                    type="button"
                    className="mfc-btn"
                    onClick={() => setDraft({ ...draft, shape: s.id })}
                    style={{
                      background: active ? C.panel3 : "transparent",
                      border: "1px solid " + (active ? C.line2 : C.line),
                      borderRadius: 10,
                      padding: "12px 10px 8px",
                      cursor: "pointer",
                      color: active ? C.text : C.muted,
                      fontFamily: "inherit",
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      gap: 8,
                      minWidth: 70,
                    }}
                  >
                    <div style={{ position: "relative", marginTop: s.id === "tabbed" ? 6 : 0 }}>
                      {s.id === "tabbed" && (
                        <div style={{ position: "absolute", top: -6, left: 4, width: 18, height: 6, background: t.border, borderRadius: "3px 3px 0 0" }} />
                      )}
                      <div style={miniShape(s.id, t)} />
                    </div>
                    <span style={{ fontSize: 12, fontWeight: 500 }}>{s.label}</span>
                  </button>
                );
              })}
            </div>

            <label style={{ ...labelStyle, marginTop: 18 }}>
              Card Colour / <span style={{ color: C.muted, textTransform: "none", letterSpacing: 0, fontWeight: 500 }}>{getTheme(draft.themeId).name}</span>
            </label>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              {THEMES.map((t) => {
                const active = draft.themeId === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    title={t.name}
                    aria-label={t.name}
                    onClick={() => setDraft({ ...draft, themeId: t.id })}
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: 16,
                      background: t.bg,
                      border: "1px solid " + (active ? C.text : t.border),
                      outline: active ? "1px solid " + C.text : "none",
                      outlineOffset: 2,
                      boxSizing: "border-box",
                      cursor: "pointer",
                      padding: 0,
                    }}
                  />
                );
              })}
            </div>
            {editor.cards.length > 0 && (
              <button
                type="button"
                className="mfc-btn"
                style={btn("ghost", { marginTop: 16, padding: "7px 12px", fontSize: 12.5 })}
                onClick={() =>
                  setEditor({ ...editor, cards: editor.cards.map((c) => ({ ...c, shape: draft.shape, themeId: draft.themeId })) })
                }
              >
                Apply this shape &amp; colour to all {editor.cards.length} cards
              </button>
            )}
          </div>

          {/* Front / Back */}
          <div style={panelStyle}>
            <label style={labelStyle}>Front (Question)</label>
            <textarea
              className="mfc-input"
              style={{ ...inputStyle, minHeight: 96, resize: "vertical" }}
              value={draft.front}
              placeholder="Type the question... (supports LaTeX / KaTeX)"
              onChange={(e) => setDraft({ ...draft, front: e.target.value })}
            />
            <ImagePicker label="Front" value={draft.frontImage} onChange={(v) => setDraft((d) => ({ ...d, frontImage: v }))} onError={setImgError} />

            <label style={{ ...labelStyle, marginTop: 20 }}>Back (Answer)</label>
            <textarea
              className="mfc-input"
              style={{ ...inputStyle, minHeight: 96, resize: "vertical" }}
              value={draft.back}
              placeholder="Type the answer... (supports LaTeX / KaTeX)"
              onChange={(e) => setDraft({ ...draft, back: e.target.value })}
            />
            <ImagePicker label="Back" value={draft.backImage} onChange={(v) => setDraft((d) => ({ ...d, backImage: v }))} onError={setImgError} />

            {imgError && <div style={{ color: C.redInk, fontSize: 13, marginTop: 8 }}>{imgError}</div>}
            {formError && <div style={{ color: C.redInk, fontSize: 13, marginTop: 8 }}>{formError}</div>}

            <div style={{ display: "flex", gap: 8, marginTop: 18, flexWrap: "wrap" }}>
              <button type="button" className="mfc-btn" style={btn("primary")} onClick={addOrUpdateCard}>
                <Icon name={draft.editingId ? "check" : "plus"} size={14} />
                {draft.editingId ? "Update Card" : "Add Card to Deck"}
              </button>
              {(draft.editingId || draft.front || draft.back || draft.frontImage || draft.backImage) && (
                <button
                  type="button"
                  className="mfc-btn"
                  style={btn("ghost")}
                  onClick={() => {
                    setDraft(emptyDraft(draft.shape, draft.themeId));
                    setFormError("");
                  }}
                >
                  {draft.editingId ? "Cancel Edit" : "Clear"}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* RIGHT: preview + card list */}
        <div style={{ display: "flex", flexDirection: "column", gap: 14, minWidth: 0 }}>
          <div style={{ ...panelStyle }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14, flexWrap: "wrap", gap: 8 }}>
              <label style={{ ...labelStyle, marginBottom: 0 }}>Live Preview</label>
              <div style={{ display: "flex", gap: 6 }}>
                {(["front", "back"] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    className="mfc-btn"
                    onClick={() => setPreviewSide(s)}
                    style={btn("ghost", {
                      padding: "5px 12px",
                      fontSize: 12.5,
                      background: previewSide === s ? C.panel3 : "transparent",
                      border: "1px solid " + (previewSide === s ? C.line2 : C.line),
                      color: previewSide === s ? C.text : C.muted,
                    })}
                  >
                    {s === "front" ? "Front" : "Back"}
                  </button>
                ))}
              </div>
            </div>
            <div style={{ marginTop: draft.shape === "tabbed" ? 30 : 0 }}>
              <CardFace card={draft} side={previewSide} style={{ height: 250 }} />
            </div>
          </div>

          <div style={panelStyle}>
            <label style={labelStyle}>Cards in this deck ({editor.cards.length})</label>
            {editor.cards.length === 0 && <div style={{ color: C.dim, fontSize: 13.5 }}>No cards yet. Add your first one on the left.</div>}
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {editor.cards.map((c, i) => {
                const t = getTheme(c.themeId);
                return (
                  <div
                    key={c.id}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 10,
                      background: C.panel2,
                      border: "1px solid " + (draft.editingId === c.id ? C.line2 : C.line),
                      borderRadius: 10,
                      padding: "8px 10px",
                    }}
                  >
                    <div style={{ width: 6, height: 34, borderRadius: 3, background: t.border, flexShrink: 0 }} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 11, color: C.dim, fontWeight: 500 }}>
                        #{i + 1} / {SHAPES.find((s) => s.id === c.shape)?.label} / {t.name}
                      </div>
                      <div style={{ fontSize: 13.5, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                        {c.front || "(image question)"}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="mfc-btn"
                      style={btn("ghost", { padding: "5px 10px", fontSize: 12 })}
                      onClick={() => {
                        setDraft({ editingId: c.id, front: c.front, back: c.back, frontImage: c.frontImage, backImage: c.backImage, shape: c.shape, themeId: c.themeId });
                        setPreviewSide("front");
                        setFormError("");
                      }}
                    >
                      <Icon name="edit" size={12} />
                      Edit
                    </button>
                    <button
                      type="button"
                      className="mfc-btn"
                      aria-label="Remove card"
                      style={btn("danger", { padding: "6px 8px", fontSize: 12 })}
                      onClick={() => {
                        setEditor({ ...editor, cards: editor.cards.filter((x) => x.id !== c.id) });
                        if (draft.editingId === c.id) setDraft(emptyDraft(draft.shape, draft.themeId));
                      }}
                    >
                      <Icon name="cross" size={12} />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  ) : null;

  /* ────────────────────────────────────────────────────────────────────────
     Render: study mode
  ──────────────────────────────────────────────────────────────────────── */

  let studyView: React.ReactNode = null;
  if (study) {
    const total = study.queue.length;
    const done = study.index >= total;
    const card = done ? null : study.queue[study.index];

    studyView = (
      <div style={{ maxWidth: 980, margin: "0 auto", padding: embedded ? "20px 0 70px" : "24px 20px 70px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 12 }}>
          <button type="button" className="mfc-btn" style={btn("ghost", { padding: "7px 12px" })} onClick={backToDecks}>
            <Icon name="arrowLeft" size={14} />
            Decks
          </button>
          <div style={{ fontSize: 17, fontWeight: 600, letterSpacing: "-.01em" }}>{study.title}</div>
          <span
            style={{
              fontSize: 11.5,
              fontWeight: 500,
              color: C.text,
              border: "1px solid " + C.line2,
              borderRadius: 20,
              padding: "3px 10px",
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            {/* The subject colour is a dot, so the text itself always follows the theme and stays readable. */}
            <span aria-hidden="true" style={{ width: 7, height: 7, borderRadius: 4, background: SUBJECT_COLOR[study.subject], display: "inline-block" }} />
            {study.subject}
          </span>
          <div style={{ marginLeft: "auto", color: C.dim, fontSize: 13.5 }}>
            {done ? "Round complete" : "Card " + (study.index + 1) + " of " + total}
          </div>
        </div>

        <div style={{ height: 3, borderRadius: 2, background: C.line, overflow: "hidden", marginBottom: 22 }}>
          <div
            style={{
              height: "100%",
              width: (total === 0 ? 0 : (study.index / total) * 100) + "%",
              background: C.muted,
              transition: "width 300ms ease",
            }}
          />
        </div>

        {done ? (
          <div style={{ ...panelStyle, maxWidth: 560, margin: "30px auto 0", textAlign: "center", padding: 30, animation: "mfcFadeUp 260ms ease" }}>
            <div style={{ fontSize: 21, fontWeight: 600, letterSpacing: "-.015em", marginBottom: 4 }}>Round summary</div>
            <div style={{ color: C.muted, fontSize: 14, marginBottom: 22 }}>
              {study.mastered.length === total ? "Every card mastered in this round." : "Good work. Keep drilling the ones you missed."}
            </div>
            <div style={{ display: "flex", justifyContent: "center", gap: 22, marginBottom: 26 }}>
              <PileStack count={study.mastered.length} color={C.green} label="Mastered" icon="check" />
              <PileStack count={study.review.length} color={C.red} label="Review" icon="cross" />
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <button
                type="button"
                className="mfc-btn"
                disabled={study.review.length === 0}
                style={btn("red", { padding: "12px 16px", fontSize: 14, opacity: study.review.length === 0 ? 0.4 : 1, cursor: study.review.length === 0 ? "not-allowed" : "pointer" })}
                onClick={() => beginRound(study, study.review)}
              >
                Study Missed Pile Only ({study.review.length} card{study.review.length === 1 ? "" : "s"})
              </button>
              <button type="button" className="mfc-btn" style={btn("primary", { padding: "12px 16px", fontSize: 14 })} onClick={() => beginRound(study, study.all)}>
                <Icon name="restart" size={14} />
                Restart Full Deck
              </button>
              <button type="button" className="mfc-btn" style={btn("ghost", { padding: "12px 16px", fontSize: 14 })} onClick={backToDecks}>
                Back to Decks
              </button>
            </div>
          </div>
        ) : (
          card && (
            <>
              <div className="mfc-compact" style={{ justifyContent: "center", gap: 14, marginBottom: 12, fontSize: 13, fontWeight: 500 }}>
                <span style={{ color: C.red }}>Review: {study.review.length}</span>
                <span style={{ color: C.green }}>Mastered: {study.mastered.length}</span>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
                <div className="mfc-side">
                  <PileStack count={study.review.length} color={C.red} label="Review" icon="cross" />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div
                    key={card.id + "-" + study.index}
                    style={{
                      animation:
                        exiting === "mastered"
                          ? "mfcToMastered 380ms ease-in forwards"
                          : exiting === "review"
                          ? "mfcToReview 380ms ease-in forwards"
                          : "mfcFadeUp 240ms ease",
                    }}
                  >
                    <FlipCard card={card} flipped={flipped} onFlip={() => !exiting && setFlipped((f) => !f)} typed={typed} height={340} />
                  </div>
                  <div style={{ textAlign: "center", color: C.dim, fontSize: 12.5, marginTop: 12 }}>
                    Click the card or press{" "}
                    <kbd style={{ background: C.panel2, border: "1px solid " + C.line2, borderRadius: 5, padding: "1px 7px", fontSize: 11.5, color: C.muted, fontFamily: "inherit" }}>Space</kbd>{" "}
                    to flip
                  </div>
                </div>
                <div className="mfc-side">
                  <PileStack count={study.mastered.length} color={C.green} label="Mastered" icon="check" />
                </div>
              </div>

              {/* Optional self-test */}
              <div style={{ maxWidth: 640, margin: "20px auto 0" }}>
                <label style={{ ...labelStyle, marginBottom: 6 }}>Write Your Answer (optional)</label>
                <input
                  className="mfc-input"
                  style={inputStyle}
                  value={typed}
                  onChange={(e) => setTyped(e.target.value)}
                  placeholder="Type your answer to compare before flipping..."
                  disabled={!!exiting}
                />
              </div>

              {/* Still Learning / Got It */}
              <div style={{ display: "flex", gap: 12, maxWidth: 640, margin: "18px auto 0" }}>
                <button
                  type="button"
                  className="mfc-btn"
                  disabled={!!exiting}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    sortCard("review");
                  }}
                  style={btn("red", { flex: 1, padding: "15px 12px", fontSize: 14, fontWeight: 500, borderRadius: 10, gap: 8 })}
                >
                  <Icon name="cross" size={15} />
                  Still Learning
                </button>
                <button
                  type="button"
                  className="mfc-btn"
                  disabled={!!exiting}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    sortCard("mastered");
                  }}
                  style={btn("green", { flex: 1, padding: "15px 12px", fontSize: 14, fontWeight: 500, borderRadius: 10, gap: 8 })}
                >
                  <Icon name="check" size={15} />
                  Got It
                </button>
              </div>

              {/* Tutor: avatar always present beside the Explain bar / speech bubble */}
              <div style={{ maxWidth: 760, margin: "26px auto 0", display: "flex", alignItems: "flex-end", gap: 16 }}>
                <TutorAvatar />
                <div
                  style={{
                    position: "relative",
                    flex: 1,
                    minWidth: 0,
                    background: C.panel,
                    border: "1px solid " + C.line2,
                    borderRadius: 12,
                    padding: "14px 16px",
                  }}
                >
                  {/* tail pointing at avatar */}
                  <span
                    style={{
                      position: "absolute",
                      left: -9,
                      bottom: 22,
                      width: 0,
                      height: 0,
                      borderTop: "8px solid transparent",
                      borderBottom: "8px solid transparent",
                      borderRight: "9px solid " + C.line2,
                    }}
                  />
                  <span
                    style={{
                      position: "absolute",
                      left: -7,
                      bottom: 22,
                      width: 0,
                      height: 0,
                      borderTop: "8px solid transparent",
                      borderBottom: "8px solid transparent",
                      borderRight: "9px solid " + C.panel,
                    }}
                  />

                  <div style={{ fontSize: 10.5, fontWeight: 600, letterSpacing: ".14em", color: C.dim, marginBottom: 10 }}>
                    MOBIC TUTOR / A-LEVEL {study.subject.toUpperCase()}
                  </div>

                  {explain.status === "idle" && (
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                      <div style={{ color: C.muted, fontSize: 13.5, lineHeight: 1.5, flex: 1, minWidth: 180 }}>
                        Stuck on this card? Get a mark-scheme walkthrough.
                      </div>
                      <button
                        type="button"
                        className="mfc-btn"
                        disabled={!!exiting}
                        onClick={(e) => {
                          e.currentTarget.blur();
                          explainCard();
                        }}
                        style={btn("ghost", { padding: "9px 14px" })}
                      >
                        <Icon name="book" size={14} />
                        Explain This Card with AI
                      </button>
                    </div>
                  )}

                  {explain.status === "loading" && (
                    <div style={{ display: "flex", alignItems: "center", gap: 8, color: C.muted, fontSize: 14, padding: "4px 0" }}>
                      Tutor is thinking
                      <span style={{ display: "inline-flex", gap: 4 }}>
                        {[0, 1, 2].map((i) => (
                          <span
                            key={i}
                            style={{ width: 5, height: 5, borderRadius: 3, background: C.muted, animation: "mfcDots 1.2s infinite", animationDelay: i * 0.2 + "s" }}
                          />
                        ))}
                      </span>
                    </div>
                  )}
                  {explain.status === "done" && <Rich text={explain.text} style={{ fontSize: 14.5, lineHeight: 1.6, color: C.text }} />}
                  {explain.status === "error" && <div style={{ color: C.redInk, fontSize: 14 }}>{explain.text}</div>}

                  {explain.status !== "idle" && (
                    <div style={{ marginTop: 14, display: "flex", gap: 8 }}>
                      {explain.status === "error" && (
                        <button type="button" className="mfc-btn" style={btn("ghost", { padding: "6px 12px", fontSize: 12.5 })} onClick={explainCard}>
                          Try again
                        </button>
                      )}
                      <button
                        type="button"
                        className="mfc-btn"
                        style={btn("ghost", { padding: "6px 12px", fontSize: 12.5 })}
                        onClick={() => {
                          explainToken.current += 1;
                          setExplain({ status: "idle", text: "" });
                        }}
                      >
                        Close Explanation
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </>
          )
        )}
      </div>
    );
  }

  /* ────────────────────────────────────────────────────────────────────────
     Root
  ──────────────────────────────────────────────────────────────────────── */

  return (
    <div
      style={{
        minHeight: embedded ? 0 : "100vh",
        background: embedded ? "transparent" : C.bg,
        color: C.text,
        fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
        WebkitFontSmoothing: "antialiased",
      }}
    >
      <style>{`
        @keyframes mfcFadeUp { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
        @keyframes mfcToMastered { to { transform: translate(40%, 40px) scale(.6); opacity: 0; } }
        @keyframes mfcToReview { to { transform: translate(-40%, 40px) scale(.6); opacity: 0; } }
        @keyframes mfcDots { 0%, 80%, 100% { opacity: .25; } 40% { opacity: 1; } }
        .mfc-btn { transition: background-color .15s ease, border-color .15s ease, filter .15s ease; }
        .mfc-btn:hover:not(:disabled) { filter: brightness(0.96); }
        .mfc-btn:active:not(:disabled) { filter: brightness(0.92); }
        .mfc-btn:disabled { cursor: not-allowed; }
        .mfc-input:focus { border-color: var(--m-field) !important; }
        .mfc-input::placeholder { color: var(--m-faint); }
        .mfc-math .katex-display { margin: .6em 0; overflow-x: auto; overflow-y: hidden; }
        .mfc-math .katex { font-size: 1.08em; }
        .mfc-math .katex-error { color: inherit !important; }
        .mfc-mathfail { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: .92em; opacity: .85; }
        .mfc-grid2 { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr); gap: 16px; align-items: start; }
        .mfc-side { display: block; }
        .mfc-compact { display: none; }
        @media (max-width: 860px) {
          .mfc-grid2 { grid-template-columns: minmax(0, 1fr); }
        }
        @media (max-width: 720px) {
          .mfc-side { display: none; }
          .mfc-compact { display: flex; }
        }
      `}</style>

      {header}
      {view === "decks" && decksView}
      {view === "editor" && editorView}
      {view === "study" && studyView}
    </div>
  );
}

export default FlashcardsGame;
