/** Clean-up for LaTeX stored in the content files, shared by the exam papers and the games. */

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
export const fixTex = (s: string): string =>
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

export const katexOpts = { strict: false, throwOnError: false };
