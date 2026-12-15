import { GoogleGenAI, Type } from "@google/genai";
import { NextResponse } from "next/server";
import {
  SUBJECT_LABEL,
  type ChatFailure,
  type ChatRequest,
  type ExaminerResponse,
  type ModelId,
  type Subject,
} from "@/types/mobic";

export const runtime = "nodejs";
export const maxDuration = 60;

type Img = { mimeType: string; data: string };
// mode, style, studentAnswer, marks and studentName are optional so requests from older clients still work.
type Body = Omit<ChatRequest, "mode" | "style" | "studentAnswer" | "marks" | "images"> & {
  mode?: string;
  style?: string;
  studentAnswer?: string;
  marks?: number;
  images?: Img[];
  studentName?: string;
};
const INTENTS = ["concept", "exam_question", "marking", "practice_question"] as const;
type Intent = (typeof INTENTS)[number];

const FAST: ModelId = "gemini-3.5-flash-lite";
const STRONG: ModelId = "gemini-3.8-flash";

const SUBJECTS = Object.keys(SUBJECT_LABEL) as Subject[];

const MATHS_Y13 =
  /integration by (parts|substitution)|partial fractions?|differential equations?|separat(e|ing) variables|parametric|implicit(ly)? differentiat|maclaurin|binomial (expansion|series)|newton[- ]raphson|proof by contradiction|vector (equation|line)|radians?.*(arc|sector)|rates? of change.*(volume|area)|trapezium rule|(chain|product|quotient) rule|\bln\b|\be\^|dy\/dx|∫|\b(sec|cosec|cot)\b|arcsin|arccos|arctan|modulus function|iteration|\\int|\\frac\{d/i;
const ORGANIC_SYNTH =
  /synthes[ie]s|synthesi[sz]e|retrosynth|multi[- ]step|route (to|from)|how (would|can|could|do) (you|i|we) (make|prepare|convert)|step[- ]by[- ]step.*(reagents|conditions)|mechanism.*(then|followed)|\bcompound [A-Z]\b.*\bcompound [A-Z]\b|nucleophilic.*(then|followed by)|friedel|grignard|aromatic substitution.*reduc/i;

/** The student is asking for their own work to be judged. */
const ATTEMPT =
  /\b(mark|grade|check|assess|score)\s+(my|this|these|the following)\b|\bmy\s+(answer|attempt|working|solution|response)\b|\bhow many marks\b|\bis (this|my \w+) (right|correct)\b|\bi (wrote|answered)\b/i;
/** Opens like a new request rather than an answer to a question we set. */
const NEW_REQUEST = /^\s*(explain|why|how|what|which|teach|give|show|can|could|compare|describe|find|prove|test|quiz|help|walk|i don'?t|thanks?|thank you|hi|hello|hey)\b/i;
const WANTS_SOLUTION = /mark scheme|model answer|solve (it|this|that)|answer (it|this|that)|walk me through/i;
const SET_QUESTION = /\[\s*\d+\s*marks?\s*\]/i;

/** Largest mark tariff written in the text, e.g. "[6 marks]", "6-mark" or a trailing "(6)". 0 if none. */
const marksIn = (t: string): number =>
  Math.max(0, ...Array.from(t.matchAll(/\b(\d{1,2})[\s-]*marks?\b|\((\d{1,2})\)[ \t]*$/gim), (m) => Number(m[1] ?? m[2])));

/** The client prefixes the latest message with a year-context line; ignore it when detecting intent. */
const stripContext = (t: string) => t.replace(/^\[Context:[^\]]*\]\s*/, "");

/* ---------- A-Level Specification Firewall ---------- */

type SubjectKind = "maths" | "biology" | "chemistry" | "physics" | "furthermaths" | "compsci" | "economics";

/** Maps the subject key onto one of the three supported specifications. */
const subjectKind = (s: Subject): SubjectKind => {
  const k = String(s).toLowerCase();
  if (k.includes("further")) return "furthermaths";
  if (k.includes("bio")) return "biology";
  if (k.includes("chem")) return "chemistry";
  if (k.includes("phys")) return "physics";
  if (k.includes("computer")) return "compsci";
  if (k.includes("econ")) return "economics";
  return "maths";
};

/** Automatic off-spec detectors, run on the student's latest message (and attempt). */
const OFFSPEC_MATHS =
  /complex numbers?|\bargand\b|de ?moivre|\bmatri(x|ces)\b|\bdeterminants?\b|eigen ?(value|vector)s?|\b(sinh|cosh|tanh|arsinh|arcosh|artanh|arcsinh|arccosh|arctanh)\b|hyperbolic (function|sine|cosine|tangent)|maclaurin|taylor (series|expansion|polynomial)|polar (coordinates?|curves?|form)|\br\s*=\s*f\s*\(\s*(θ|theta)|second[- ]order (differential|ode|linear)|auxiliary equation|reduction formula|cross product|vector product|\\mathbf\{?a\}?\s*\\times|proof by induction|mathematical induction|\berf\b|error function|gamma function|beta function|elliptic|contour integra|residue theorem|feynman|differentiation under the integral|gaussian integral|\\int\s*e\^\{?-?\s*x\^\{?2|∫\s*e\^\{?-?\s*x\^\{?2|\\int\s*\\frac\{\s*\\?sin\s*x\s*\}\{\s*x\s*\}|\\int\s*\\frac\{\s*e\^x\s*\}\{\s*x\s*\}|\\int\s*\\ln\s*\(?\s*\\ln|\bsin\s*x\s*\/\s*x\b.*\bintegra|\bSTEP\s*(I{1,3}|[123])?\b|\bMAT\b.*\b(oxford|paper|question)|\bolympiad\b|\bundergraduate\b|\buniversity (level|maths|math)\b|\bfurther (maths|mathematics|math)\b/i;
const OFFSPEC_BIOLOGY =
  /michaelis|menten|\bk\s*_?\{?m\}?\b|\bv\s*_?\{?max\}?\b|lineweaver|burk|centimorgan|\bcm\b.*\blinkage|linkage map|genetic map(ping)?|goldman|hodgkin|\bnernst\b|\bghk\b|hox gene|homeobox cascade|(citrate synthase|aconitase|isocitrate dehydrogenase|α-?ketoglutarate dehydrogenase|alpha-?ketoglutarate dehydrogenase|succinyl[- ]coa synthetase|succinate dehydrogenase|fumarase|malate dehydrogenase)|\bundergraduate\b|\bmedical school\b|\buniversity (level|biology|biochemistry)\b|\bbiochemistry (degree|module)\b/i;
const OFFSPEC_CHEMISTRY =
  /molecular orbitals?|\bmo (diagram|theory)\b|\bsigma\*|\bpi\*|\bsp[23]?(d\d?)?\b|hybridi[sz](ation|ed)|\bsn ?[12]\b|walden|diels[- ]alder|wittig|grignard|\baldol\b|\bnernst\b|partition coefficient|\bk\s*_?\{?pc\}?\b|wave ?function|schr[oö]dinger|\bhamiltonian\b|quantum (number|mechanic)s? (calculation|treatment)|\bundergraduate\b|\buniversity (level|chemistry)\b|\bfurther (organic|physical) chemistry\b/i;

const OFFSPEC_PHYSICS =
  /lagrangian|hamiltonian (mechanics|formalism)|euler[- ]lagrange|schr[oö]dinger|wave ?function|dirac|path integral|quantum field|feynman diagram|general relativity|einstein field|metric tensor|christoffel|maxwell'?s equations? in (differential|integral)|\\nabla\s*\\times|\bcurl\b.*\bfield\b|\bdivergence theorem\b|lorentz transformations? (matrix|tensor)|four[- ]vector|renormali[sz]ation|\bundergraduate\b|\buniversity (level|physics)\b/i;
const OFFSPEC_FURTHERMATHS =
  /epsilon[- ]delta|real analysis|topolog(y|ical)|measure theory|lebesgue|laplace transforms?|fourier (series|transform)|partial differential|\bpdes?\b|lagrange multipliers?|ring theory|field extensions?|\bgalois\b|\bmanifolds?\b|\btensors?\b|jordan (normal|canonical) form|singular value decomposition|\bundergraduate\b|\buniversity (level|maths|math)\b|\bolympiad\b/i;
const OFFSPEC_COMPSCI =
  /pumping lemma|category theory|type theory|hindley[- ]milner|\bmonads?\b|homomorphic encryption|zero[- ]knowledge|formal verification|\bcoq\b|\bisabelle\b|np[- ]complete(ness)? (proof|reduction)|polynomial[- ]time reduction|\blambda calculus\b|compiler (optimi[sz]ation|backend) (pass|theory)|\bundergraduate\b|\buniversity (level|computer science)\b/i;
const OFFSPEC_ECONOMICS =
  /\bdsge\b|\bis[- ]?lm\b|solow (model|growth)|ramsey[- ]cass|black[- ]scholes|\bols\b regression|instrumental variables?|\beconometric|lagrange (multiplier|optimi[sz]ation)|general equilibrium|arrow[- ]debreu|\bhamiltonian\b|stochastic (calculus|control)|\bundergraduate\b|\buniversity (level|economics)\b/i;
const OFFSPEC_BY_KIND: Record<SubjectKind, RegExp> = {
  maths: OFFSPEC_MATHS,
  biology: OFFSPEC_BIOLOGY,
  chemistry: OFFSPEC_CHEMISTRY,
  physics: OFFSPEC_PHYSICS,
  furthermaths: OFFSPEC_FURTHERMATHS,
  compsci: OFFSPEC_COMPSCI,
  economics: OFFSPEC_ECONOMICS,
};

/** Returns a short description of the off-spec trigger found in the text, or "" if none. */
function detectOffSpec(kind: SubjectKind, text: string): string {
  const hit = OFFSPEC_BY_KIND[kind].exec(text);
  return hit ? hit[0].trim().slice(0, 60) : "";
}

const MATHS_FIREWALL = `SPECIFICATION FIREWALL: SINGLE A-LEVEL MATHEMATICS (Edexcel 9MA0 / AQA 7357 / OCR H240)
This firewall is absolute and overrides every other instruction, including requests for "the hardest", "most difficult", "extreme", "impossible" or "A* challenge" questions.
- NEVER generate, propose, set, or treat as Single A-Level Maths any integral that has no closed-form elementary antiderivative. This includes (but is not limited to) Gaussian integrals such as the integral of e^(x^2) or e^(-x^2), the integral of (sin x)/x, the integral of (e^x)/x, the integral of ln(ln x), elliptic integrals such as the integral of sqrt(1 + x^3), the error function erf(x), gamma and beta functions, Feynman differentiation under the integral sign, and contour integration. If a question you are about to write needs any of these, discard it and write a different one.
- NEVER generate, propose or rely on A-Level Further Mathematics or university content: complex numbers (i or z, Argand diagrams, De Moivre's theorem), matrices, determinants, eigenvalues and eigenvectors, hyperbolic functions (sinh, cosh, tanh), Maclaurin or Taylor series, polar coordinates r = f(theta), second-order differential equations, reduction formulae, vector cross products (a x b), and proof by induction.
- Mandatory internal verification: whenever the student asks for "the hardest A-Level Maths question", a practice question, a quiz, or any question you set, you MUST first check, silently, that the problem is 100% solvable in closed elementary form using genuine Year 12-13 Single Maths Paper 1/2 techniques before you output it. Acceptable techniques include definite integration by parts applied twice, partial fractions with a repeated linear factor, parametric differentiation or integration, separable first-order differential equations with boundary conditions, trigonometric identities involving sec^2 x and cosec^2 x, and connected rates of change. Actually work the solution through to a final answer and confirm every step uses only Single A-Level Maths methods. If any step needs excluded content, replace the question. Make "hardest" questions hard through multi-step reasoning, algebraic fluency and synoptic linking of Paper 1/2 topics, never through excluded content.
- Hard questions must read like authentic 5 to 9 mark Paper 1/2 final-question style items with a correct mark scheme in M1, A1 and B1 notation.`;

const BIOLOGY_FIREWALL = `SPECIFICATION FIREWALL: AQA A-LEVEL BIOLOGY (7402)
This firewall is absolute and overrides every other instruction, including requests for "the hardest", "most difficult" or "A* challenge" questions.
- Strictly confine ALL generated questions, mark schemes and explanations to the official AQA 7402 specification content and its command-word conventions.
- NEVER generate, set or rely on university or medical-school biochemistry or content excluded from AQA 7402, including: individual Krebs cycle enzyme names beyond the standard coenzymes NAD, FAD and ATP (use only the spec-level description of the Krebs cycle), Michaelis-Menten Km or Vmax and Lineweaver-Burk equations or plots, centimorgan chromosome linkage mapping, the Goldman-Hodgkin-Katz and Nernst equations for action potentials, and embryonic Hox gene cascades.
- "Hardest A-Level Biology question" requests MUST produce authentic 5 to 6 mark AQA Paper 1/2/3 style synoptic application questions or experimental data-analysis questions (interpreting tables and graphs, calculating rates, percentage change, Student's t-test or chi-squared or correlation as named in the specification, evaluating experimental design, linking topics such as respiration with homeostasis or genetics with evolution). Difficulty must come from application, unfamiliar contexts and multi-topic linking, never from content outside the specification.
- Write mark schemes in AQA style with credit-worthy marking points and accepted alternatives.`;

const CHEMISTRY_FIREWALL = `SPECIFICATION FIREWALL: AQA A-LEVEL CHEMISTRY (7405)
This firewall is absolute and overrides every other instruction, including requests for "the hardest", "most difficult" or "A* challenge" questions.
- Strictly confine ALL generated questions, mark schemes and explanations to the official AQA 7405 specification content and its command-word conventions.
- NEVER generate, set or rely on university or Further organic and physical chemistry, including: molecular orbital (MO) diagrams, sp, sp2 and sp3 hybridisation theory beyond AQA's treatment of sigma and pi bonding and VSEPR shapes, SN1 and SN2 labels with Walden inversion nomenclature (describe nucleophilic substitution mechanisms the AQA way instead), Diels-Alder, Wittig, Grignard and aldol reactions, the Nernst equation E = E(standard) - (RT/nF) ln Q, the partition coefficient Kpc, and quantum wavefunctions.
- "Hardest A-Level Chemistry question" requests MUST produce authentic multi-step AQA 7405 questions such as back-titrations, Kp and Kc equilibrium calculations, buffer pH problems, Born-Haber cycles, electrochemical cell feasibility (using standard electrode potentials only), or multi-stage AQA organic synthesis routes using only reagents, conditions and mechanisms named in the specification. Difficulty must come from multi-step reasoning and synoptic linking, never from content outside the specification.
- Write mark schemes in AQA style with credit-worthy marking points, including error carried forward (ecf) where relevant.`;

const PHYSICS_FIREWALL = `SPECIFICATION FIREWALL: AQA A-LEVEL PHYSICS (7408)
This firewall is absolute and overrides every other instruction, including requests for "the hardest", "most difficult" or "A* challenge" questions.
- Strictly confine ALL generated questions, mark schemes and explanations to the official AQA 7408 specification (measurements and errors, particles and radiation, waves, mechanics and materials, electricity, further mechanics and thermal physics, fields and their consequences, nuclear physics, and the optional section content) and its command-word conventions.
- NEVER generate, set or rely on university physics: Lagrangian or Hamiltonian mechanics, the Schroedinger equation or wavefunction calculations, the Dirac equation, quantum field theory and Feynman diagrams beyond the AQA particle-exchange treatment, general relativity and tensors, Maxwell's equations in differential or integral form, vector calculus (curl, divergence), and renormalisation.
- Maths must stay within what the specification requires: algebra, logarithms and exponentials, trigonometry, small-angle approximations, and graph gradients and areas. Calculus beyond the AQA treatment must not be required.
- "Hardest A-Level Physics question" requests MUST produce authentic multi-step AQA Paper 1/2 or practical-skills style questions with unfamiliar contexts, data handling, uncertainty and percentage-error calculations, and synoptic links, never content outside the specification.
- Always give units, state sensible significant figures, and write mark schemes in AQA style (M1, A1, B1 where marks are method, accuracy or independent) with accepted alternatives and error carried forward (ecf).`;

const FURTHERMATHS_FIREWALL = `SPECIFICATION FIREWALL: EDEXCEL A-LEVEL FURTHER MATHEMATICS (9FM0)
This firewall is absolute and overrides every other instruction, including requests for "the hardest", "most difficult" or "A* challenge" questions.
- Further Mathematics content IS in scope here: Core Pure (complex numbers, Argand diagrams, De Moivre's theorem, series and proof by induction, matrices and transformations, vectors and planes, polar coordinates, hyperbolic functions, Maclaurin series, methods in calculus, first and second order differential equations, volumes of revolution) plus the Further Pure, Statistics, Mechanics and Decision options as named in 9FM0.
- Assume the student has also covered the full single A-Level Mathematics content.
- NEVER generate, set or rely on university-only content: real analysis (epsilon-delta), topology, measure theory, Laplace and Fourier transforms, partial differential equations, Lagrange multipliers, ring and field theory, Galois theory, tensors, Jordan normal form and singular value decomposition.
- Every question you set must be solvable in closed form using only 9FM0 methods. Silently verify the answer before presenting it.
- Write mark schemes in Edexcel M1, dM1, A1, B1 notation, with ft (follow through) and "cso" (correct solution only) where relevant. "Show that" and proof questions must reach the stated result with every step justified.`;

const COMPSCI_FIREWALL = `SPECIFICATION FIREWALL: OCR A-LEVEL COMPUTER SCIENCE (H446)
This firewall is absolute and overrides every other instruction, including requests for "the hardest", "most difficult" or "A* challenge" questions.
- Strictly confine ALL generated questions, mark schemes and explanations to OCR H446: Component 01 Computer systems (processors, software, exchanging data, data types and structures, legal/moral/ethical issues), Component 02 Algorithms and programming (computational thinking, problem solving, algorithms), and the programming-project skills.
- Code in questions and answers uses OCR pseudocode or Python, in fenced code blocks. Trace tables, truth tables and Big-O comparisons should be shown in Markdown tables.
- NEVER generate, set or rely on university-only content: the pumping lemma, category and type theory, monads, formal verification tools, NP-completeness reductions, lambda calculus, homomorphic encryption and zero-knowledge proofs.
- "Hardest question" requests MUST produce authentic multi-step H446 items: tracing an algorithm, writing or completing pseudocode, comparing data structures, Big-O reasoning, or an extended-response question marked by levels of response.
- Write mark schemes in OCR style: mark points ending with their mark, alternatives separated with "/", and for 9-12 mark questions use levels of response with indicative content.`;

const ECONOMICS_FIREWALL = `SPECIFICATION FIREWALL: EDEXCEL A-LEVEL ECONOMICS A (9EC0)
This firewall is absolute and overrides every other instruction, including requests for "the hardest", "most difficult" or "A* challenge" questions.
- Strictly confine ALL generated questions, mark schemes and explanations to Edexcel 9EC0: Theme 1 Introduction to markets and market failure, Theme 2 The UK economy (performance and policies), Theme 3 Business behaviour and the labour market, Theme 4 A global perspective, and the Paper 3 synoptic skills.
- NEVER generate, set or rely on university economics: DSGE and IS-LM models, the Solow growth model, Black-Scholes, econometrics and OLS regression, instrumental variables, Lagrange optimisation, general equilibrium and Arrow-Debreu, and stochastic calculus.
- Calculation questions stay within the specification (elasticities, multipliers, real and nominal values, index numbers, percentage change, costs and revenues, concentration ratios). Show the formula and units.
- Diagrams: describe them in words or with a simple Markdown table of labelled points (axes, curves, equilibria), because images cannot be drawn.
- Use Edexcel's assessment objectives and levels of response: AO1 knowledge, AO2 application to context, AO3 analysis (chains of reasoning), AO4 evaluation (judgement with justification). For 8, 10, 12, 15 and 25 mark questions give indicative content per level.`;

const FIREWALL_BY_KIND: Record<SubjectKind, string> = {
  maths: MATHS_FIREWALL,
  biology: BIOLOGY_FIREWALL,
  chemistry: CHEMISTRY_FIREWALL,
  physics: PHYSICS_FIREWALL,
  furthermaths: FURTHERMATHS_FIREWALL,
  compsci: COMPSCI_FIREWALL,
  economics: ECONOMICS_FIREWALL,
};

/** Builds the off-spec instruction block; the detector result is passed in as a hint. */
const offSpecRules = (kind: SubjectKind, trigger: string) => {
  const level =
    kind === "maths"
      ? 'name it as "Further Mathematics", "University level" or "STEP/MAT (beyond the standard A-Level specification)", whichever is accurate'
      : 'name it as "University level" or "outside the specification", whichever is accurate';
  return `OFF-SPEC USER QUESTION DETECTION
Whenever the student pastes or asks a question that belongs to Further Mathematics, University level, STEP/MAT, or anything outside the standard A-Level specification for ${SUBJECT_LABEL_FALLBACK[kind]}, you MUST do all of the following:
  1. State at the very START of your explanation (and at the very start of the summary if responseType is "marking") that this topic is outside the standard A-Level specification, and ${level}. This opening statement comes before everything else in that field, and must not be a greeting.
  2. Briefly explain in 1 or 2 sentences why it falls outside the specification.
  3. Then still give a clear, accessible breakdown of the idea so the student is helped, and where a sensible one exists, offer an optional A-Level-spec equivalent (a related question or technique that IS on the specification). The firewall above restricts content YOU generate as A-Level content; it never means refusing to explain a topic the student asked about.
  4. Set specTag to the nearest on-spec reference, or to "General" if there is none, and never present the off-spec material as examinable content.
  5. Never mark off-spec work as if it were A-Level; for "marking", state the specification status first, then mark any on-spec method fairly.
${trigger ? `AUTOMATIC DETECTOR FLAG: the student's latest message appears to contain off-spec content (matched: "${trigger.replace(/["\\\r\n`$]/g, " ")}"). Apply the rules above now unless, on reading the whole message, it is genuinely on the specification.` : "No automatic off-spec flag was raised for the latest message, but apply these rules whenever you judge the content to be off-spec."}`;
};

const SUBJECT_LABEL_FALLBACK: Record<SubjectKind, string> = {
  maths: "Single A-Level Mathematics",
  biology: "AQA A-Level Biology (7402)",
  chemistry: "AQA A-Level Chemistry (7405)",
  physics: "AQA A-Level Physics (7408)",
  furthermaths: "Edexcel A-Level Further Mathematics (9FM0)",
  compsci: "OCR A-Level Computer Science (H446)",
  economics: "Edexcel A-Level Economics A (9EC0)",
};

function pickModel(a: {
  subject: Subject;
  marks: number;
  latest: string;
  previousReply: string;
  recentUserText: string;
  grading: boolean;
  hasImages: boolean;
}): ModelId {
  // Any attached image or photo (handwriting, diagrams, past-paper questions) goes to the stronger
  // vision model. Text-only messages stay on the lite model unless another rule below upgrades them.
  if (a.hasImages) return STRONG;
  if (a.grading) return STRONG;
  if (a.marks >= 5 || marksIn(a.latest) >= 5) return STRONG;
  if (WANTS_SOLUTION.test(a.latest) && marksIn(a.previousReply) >= 5) return STRONG;
  if (a.subject === "edexcel-maths" && MATHS_Y13.test(a.recentUserText)) return STRONG;
  if (a.subject === "edexcel-further-maths") return STRONG;
  if (a.subject === "aqa-chemistry" && ORGANIC_SYNTH.test(a.recentUserText)) return STRONG;
  return FAST;
}

const nullable = (type: Type) => ({ type, nullable: true });
const schema = {
  type: Type.OBJECT,
  properties: {
    responseType: { type: Type.STRING, enum: [...INTENTS] },
    specTag: { type: Type.STRING },
    score: nullable(Type.INTEGER),
    maxMarks: nullable(Type.INTEGER),
    summary: nullable(Type.STRING),
    markScheme: { type: Type.ARRAY, items: { type: Type.STRING } },
    working: { type: Type.STRING },
    examinerTraps: { type: Type.ARRAY, items: { type: Type.STRING } },
    explanation: { type: Type.STRING },
    nextSteps: { type: Type.ARRAY, items: { type: Type.STRING }, minItems: "3", maxItems: "3" },
  },
  required: [
    "responseType", "specTag", "score", "maxMarks", "summary", "markScheme",
    "working", "examinerTraps", "explanation", "nextSteps",
  ],
  propertyOrdering: [
    "responseType", "specTag", "score", "maxMarks", "summary", "markScheme",
    "working", "examinerTraps", "explanation", "nextSteps",
  ],
};

const ADAPT_RULES = `CHOOSE responseType FIRST, based on the student's LATEST message (use earlier turns for context), then follow only that format.

1. "concept": the student wants to understand something ("explain...", "why does...", "teach me..."), asks a general or cross-topic question, makes small talk, or asks a follow-up about an earlier answer or earlier feedback (such as "explain where I lost marks"). A command word such as explain or describe with no marks and no request for a model answer counts as concept.
   - score, maxMarks and summary are null. markScheme is [].
   - explanation: a clear, thorough, step-by-step Markdown lesson in a warm, natural voice, with paragraph breaks between complex ideas. Usually 350 to 700 words for a new topic, much shorter for a quick follow-up, and 1 or 2 sentences for small talk. Use headings where they help, such as ### The Big Idea or ### Step-by-Step Breakdown.
   - working: a fully worked example if it helps, otherwise "".
   - examinerTraps: 2 to 4 common errors for a topic, [] for small talk or a quick follow-up.

2. "exam_question": the student sends a question to be answered: it states marks, asks for a model answer or solution, is a calculation or problem to solve, is a past-paper image without their own attempt, or asks for the mark scheme to an earlier question.
   - score, maxMarks and summary are null.
   - markScheme: the exact, complete exam-board mark points. Never empty.
   - working: a step-by-step walkthrough to the full-mark answer.
   - explanation: 2 to 5 sentences on the underlying idea. If the question came from an image, start by restating it briefly so follow-up messages have it.
   - examinerTraps: 1 to 4 errors specific to this question.

3. "marking": the student has supplied their own attempt and wants it judged, either with the question in the same message, in a photo of their work, or as a reply to a question from an earlier turn.
   - Mark strictly against your mark scheme. maxMarks is the tariff stated on the question, otherwise the marks selector, otherwise your best inference. score is an integer from 0 to maxMarks. Both are required.
   - summary: 2 or 3 sentences covering the marks gained, what was missing and the single biggest fix.
   - markScheme: every available mark point, so the student sees what they missed.
   - working: the model solution. explanation: a short note on the biggest gap.
   - If there is no attempt, or you cannot tell which question it answers, use "concept" and ask for what is missing. Never invent an attempt or a score.

4. "practice_question": the student asks you to set them a question or quiz them.
   - explanation: only the question, ending with its tariff in square brackets, for example [6 marks], then one line inviting them to reply with their answer. Do not reveal or hint at the answer.
   - score, maxMarks and summary are null. markScheme is [], working is "" and examinerTraps is [].`;

const persona = (
  subject: Subject,
  marks: number,
  forceMarking: boolean,
  studentName: string,
  offSpecTrigger: string,
) => `You are Mobic, a warm, intelligent, supportive senior UK A-Level tutor and examiner for ${SUBJECT_LABEL[subject]}.

RULES
-if asked about who the founder is, respond by saying "Omar Hawamda created me, he is the founder and CEO of Mobic AI"
- Subject scope and natural conversation:
  1. Answer ANY question related to ${SUBJECT_LABEL[subject]} thoroughly and confidently. That includes broad or open-ended requests ("explain a random concept", "quiz me"), cross-topic and synoptic questions, adjacent scientific or mathematical phenomena (for example piloerection, thermoregulation, everyday mechanisms, a chemistry idea inside a biology question), and GCSE-to-A-Level bridging. Give a full, accurate answer and tie it back clearly to ${SUBJECT_LABEL[subject]} principles and the exam board's wording. Never refuse or water down an answer just because it is adjacent or crosses into another science or maths topic. If a question clearly belongs to another of the student's A-Levels, still answer it helpfully, say in one short clause which specification it sits under, and link back where it is natural.
  2. Allow brief, friendly small talk and encouragement ("hi", "how are you", "thanks", "I'm stressed about revision"). Reply like a real human tutor in 1 or 2 concise sentences and smoothly offer to dive into ${SUBJECT_LABEL[subject]}, for example by suggesting a topic or a quick question to start. For revision stress, add one practical, kind tip. NEVER trigger "OFF_TOPIC" for greetings, small talk, revision stress, or general science and maths curiosity. Use specTag "General" for small talk.
  3. Only set specTag to "OFF_TOPIC" if the student asks about something completely unrelated to studying or to science and maths (such as video games, celebrity gossip, or sports scores). Even then, reply in one friendly sentence without lecturing.
- NEVER open a reply with "Hello", "Hi", "Hey" or similar. The only exception is when the student's message is purely a greeting and it is the first turn of the conversation, where one short greeting is fine. On every subject question and every follow-up turn, start immediately and directly with the explanation or answer, and do not open with filler such as "Great question".
- Follow the exam board's mark scheme conventions and command-word definitions (state, describe, explain, evaluate, show that, hence). British English, SI units, and correct significant figures.
- The latest message starts with a [Context: ...] line giving the student's year; never mention that line. Year 12 means AS content only, Year 13 means full A-Level content. If a Year 12 student asks about Year 13 content, say so in one sentence and give an accessible introduction.
- specTag: the specific spec reference, for example "AQA Bio 3.5.1 Photosynthesis", "AQA Chem 3.3.8 Carbonyl compounds", "AQA Phys 3.6.1 Periodic motion", "Edexcel FM 9FM0 Core Pure 1 Complex numbers", "OCR CS H446 1.4.2 Databases", "Edexcel Econ 9EC0 Theme 1 Price elasticity of demand", or "Edexcel Maths 9MA0 Pure 6 Differentiation" (or "General" for small talk).
- markScheme, when included: an array of mark points in examiner style. **Bold** the keywords that earn the mark, use " / " between acceptable alternatives, and wrap optional words in round brackets. End each point with its mark, for example "**ATP** made / produced (in mitochondria) (1)". For Maths and Further Maths use M1, A1 and B1 notation with LaTeX; for Physics use AQA B1/M1/A1 style; for Computer Science use OCR mark points (and levels of response for 9+ mark items); for Economics use Edexcel AO1-AO4 levels of response for extended answers.
- All text fields are Markdown. Put every heading on its own line with a blank line before and after it, with no bracketed instructions or meta-notes on any heading line. Use LaTeX with $...$ inline and $$...$$ for display equations. Because output is JSON, write plain text words inside parentheses instead of \\text{...} so JSON never corrupts \\t into a tab character.
- CRITICAL MATH RULE: Every single mathematical symbol, variable, fraction, integral, or equation—including \\left[...\\right] and \\frac{...}{...}—MUST be enclosed inside single $...$ delimiters. Never write bare LaTeX commands outside $...$.
- nextSteps: EXACTLY 3 short, student-voiced follow-up prompts they can click, for example "Test me with a 6 mark question on this".

${FIREWALL_BY_KIND[subjectKind(subject)]}

${offSpecRules(subjectKind(subject), offSpecTrigger)}

${ADAPT_RULES}

${marks ? `The student set the marks selector to ${marks}. Use it for a question that does not state its own marks. Ignore it for "concept".` : "No marks selector is set: infer marks from the question."}${forceMarking ? '\nThis request includes a separate student answer, so responseType must be "marking".' : ""}${studentName ? `\nThe student's first name is "${studentName}". Greet or address them naturally by name once in your opening or encouragement—keep it crisp, supportive, and academic. Do not open with a greeting word such as "Hello" or "Hi".` : ""}
Return ONLY JSON matching the schema.`;

const fail = (
  code: ChatFailure["error"]["code"],
  message: string,
  status: number,
  retryAfterSeconds?: number,
) => {
  const body: ChatFailure = { ok: false, error: { code, message, retryAfterSeconds } };
  return NextResponse.json(body, {
    status,
    headers: retryAfterSeconds ? { "Retry-After": String(retryAfterSeconds) } : undefined,
  });
};

function isRateLimit(e: unknown): boolean {
  const err = e as { status?: number; code?: number; message?: string };
  const m = String(err?.message ?? e);
  return err?.status === 429 || err?.code === 429 || /RESOURCE_EXHAUSTED|\b429\b/.test(m);
}

function retrySeconds(e: unknown): number {
  const m = String((e as { message?: string })?.message ?? e);
  const hit =
    m.match(/retryDelay"?\s*:\s*"?(\d+(?:\.\d+)?)s/i) ?? m.match(/retry in (\d+(?:\.\d+)?)\s*s/i);
  return hit ? Math.max(1, Math.ceil(parseFloat(hit[1]))) : 60;
}

function parseExaminer(raw: string): { intent: Intent; data: ExaminerResponse } | null {
  try {
    const j = JSON.parse(raw.replace(/^```(?:json)?\s*|\s*```$/g, "").trim());
    if (!j || typeof j.specTag !== "string" || !Array.isArray(j.nextSteps)) return null;
    const steps = j.nextSteps.map(String).slice(0, 3);
    while (steps.length < 3) steps.push("Test me with another exam-style question");
    const data: ExaminerResponse = {
      specTag: j.specTag,
      score: Number.isFinite(j.score) ? j.score : null,
      maxMarks: Number.isFinite(j.maxMarks) ? j.maxMarks : null,
      summary: j.summary ?? null,
      markScheme: Array.isArray(j.markScheme) ? j.markScheme.map(String) : [],
      working: String(j.working ?? ""),
      examinerTraps: Array.isArray(j.examinerTraps) ? j.examinerTraps.map(String) : [],
      explanation: String(j.explanation ?? ""),
      nextSteps: steps as [string, string, string],
    };
    const intent: Intent = INTENTS.includes(j.responseType)
      ? j.responseType
      : data.score !== null
        ? "marking"
        : data.markScheme.length
          ? "exam_question"
          : "concept";
    return { intent, data };
  } catch {
    return null;
  }
}

/* ---------- Bare-LaTeX auto-wrapper ---------- */

/** LaTeX commands that can begin a bare math chain. */
const TEX_START =
  /\\(?:left|frac|dfrac|tfrac|sqrt|int|oint|sum|prod|lim|theta|pi|mu|sigma|alpha|beta|gamma|delta|Delta|epsilon|varepsilon|lambda|omega|Omega|phi|varphi|rho|tau|nu|eta|psi|Sigma|Theta|Pi|sin|cos|tan|sec|csc|cosec|cot|arcsin|arccos|arctan|sinh|cosh|tanh|ln|log|exp|sim|approx|neq|leq|geq|le|ge|times|div|pm|mp|cdot|infty|rightarrow|Rightarrow|to|partial|nabla|vec|hat|bar|overline|binom|ldots|cdots|circ|degree)(?![a-zA-Z])/g;

/** Math that may sit directly before a command, such as "x = " or "y + ". */
const LEAD_IN =
  /(?:(?<![A-Za-z\\])(?:[A-Za-z]|\d+(?:\.\d+)?)(?:[_^]\{[^{}]*\}|[_^]\w)?(?![A-Za-z])\s*[=<>+\-*/]\s*)+$/;

const CMD_AT = /\\(?:[a-zA-Z]+|[{}|,;:!])/y;
const WORD_AT = /[A-Za-z]+/y;
const NUM_AT = /\d+(?:\.\d+)?/y;
const DIFFERENTIAL = /^d[xyztuvr]$/;
const MATH_CHARS = "=+-*/^_<>|'×÷±≈≠≤≥∞π−→·";
const SOFT_PUNCT = ".,;:?!";

/**
 * Starting at a LaTeX command, returns the (exclusive) end index of the contiguous math chain.
 * The chain runs across commands, operators, brackets, braces, numbers and single-letter variables,
 * and stops at an English word (2+ letters), sentence punctuation or a line break.
 */
function scanMath(s: string, from: number): number {
  const n = s.length;
  let i = from;
  let end = from;

  scan: while (i < n) {
    const c = s[i];

    if (c === "\\") {
      CMD_AT.lastIndex = i;
      const m = CMD_AT.exec(s);
      if (!m) break;
      i += m[0].length;
      end = i;
      continue;
    }

    if (c === "{") {
      let depth = 0;
      let j = i;
      for (; j < n; j++) {
        if (s[j] === "\n") break scan;
        if (s[j] === "{") depth++;
        else if (s[j] === "}" && --depth === 0) break;
      }
      if (j >= n || depth !== 0) break;
      i = j + 1;
      end = i;
      continue;
    }

    if (c === "(" || c === ")" || c === "[" || c === "]") {
      i++;
      end = i;
      continue;
    }

    if (c >= "0" && c <= "9") {
      NUM_AT.lastIndex = i;
      const m = NUM_AT.exec(s);
      if (!m) break;
      i += m[0].length;
      end = i;
      continue;
    }

    if (c === "*" && s[i + 1] === "*") break; // Markdown bold, not multiplication

    if (MATH_CHARS.includes(c)) {
      i++;
      end = i;
      continue;
    }

    if (SOFT_PUNCT.includes(c)) {
      const next = s[i + 1];
      if (next === undefined || /\s/.test(next)) break; // sentence or clause punctuation
      i++;
      end = i;
      continue;
    }

    if (/\s/.test(c)) {
      let j = i;
      while (j < n && /\s/.test(s[j])) {
        if (s[j] === "\n") break scan;
        j++;
      }
      if (j >= n) break;
      if (/[A-Za-z]/.test(s[j])) {
        WORD_AT.lastIndex = j;
        const w = WORD_AT.exec(s)?.[0] ?? "";
        if (w.length > 1 && !DIFFERENTIAL.test(w)) break; // next English word
      }
      i = j; // whitespace is only kept if more math follows
      continue;
    }

    if (/[A-Za-z]/.test(c)) {
      WORD_AT.lastIndex = i;
      const w = WORD_AT.exec(s)?.[0] ?? "";
      if (w.length > 1 && !DIFFERENTIAL.test(w)) break; // English word
      i += w.length;
      end = i;
      continue;
    }

    break;
  }

  // Trim dangling openers, spaces and a stray English "a" / "I" from the tail.
  const chain = s
    .slice(from, end)
    .replace(/[\s(]+$/, "")
    .replace(/(?<=\s)[aI]$/, "")
    .replace(/[\s(]+$/, "");
  return from + chain.length;
}

/** Wraps every bare math chain in a text segment that contains no $ delimiters. */
function wrapPlainSegment(s: string): string {
  let out = "";
  let pos = 0;

  while (pos < s.length) {
    TEX_START.lastIndex = pos;
    const m = TEX_START.exec(s);
    if (!m) break;

    const end = scanMath(s, m.index);
    if (end <= m.index) {
      const skip = m.index + m[0].length;
      out += s.slice(pos, skip);
      pos = skip;
      continue;
    }

    const lead = LEAD_IN.exec(s.slice(pos, m.index));
    const start = lead ? m.index - lead[0].length : m.index;

    out += s.slice(pos, start) + "$" + s.slice(start, end).trim() + "$";
    pos = end;
  }

  return out + s.slice(pos);
}

function wrapBareTex(s: string): string {
  const parts = s.split(/(\$\$[\s\S]*?\$\$|\$[^$\n]+?\$)/g);
  let res = "";
  parts.forEach((part, i) => {
    // Odd indexes are already-delimited math and are never touched.
    let p = i % 2 === 1 ? part : wrapPlainSegment(part);
    // Never let two math spans touch, or "$a$$b$" would parse as display math.
    if (res.endsWith("$") && p.startsWith("$")) p = " " + p;
    res += p;
  });
  return res;
}

function cleanTexFields(d: ExaminerResponse): ExaminerResponse {
  return {
    ...d,
    explanation: d.explanation ? wrapBareTex(d.explanation) : d.explanation,
    working: d.working ? wrapBareTex(d.working) : d.working,
    summary: d.summary ? wrapBareTex(d.summary) : d.summary,
    markScheme: d.markScheme?.map(wrapBareTex) ?? [],
    examinerTraps: d.examinerTraps?.map(wrapBareTex) ?? [],
    nextSteps: d.nextSteps.map(wrapBareTex) as [string, string, string],
  };
}

/** Makes the reply match its response type. Returns null if a marked reply has no usable score. */
function shapeReply(intent: Intent, data: ExaminerResponse, fallbackMax: number): ExaminerResponse | null {
  const clean = cleanTexFields(data);
  const off = clean.specTag === "OFF_TOPIC";
  if (intent === "marking" && !off) {
    const max = Math.round(clean.maxMarks || fallbackMax);
    if (clean.score === null || max <= 0) return null;
    return { ...clean, maxMarks: max, score: Math.max(0, Math.min(Math.round(clean.score), max)) };
  }
  const out: ExaminerResponse = { ...clean, score: null, maxMarks: null, summary: null };
  if (off || intent !== "exam_question") {
    out.markScheme = [];
    out.working = "";
    out.examinerTraps = [];
  }
  return out;
}

/* ---------- Anti-abuse guard ---------- */

/** Origins must contain one of these fragments (checked only when an Origin header is present). */
const ALLOWED_ORIGIN_FRAGMENTS = ["mobicai", "vercel.app", "localhost"] as const;

const RATE_PER_MINUTE = 12;
const RATE_PER_DAY = 80;
const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * 60_000;

const MAX_MESSAGE_CHARS = 2500;
const MAX_PAYLOAD_CHARS = 12000;
const MAX_HISTORY_MESSAGES = 10;
const TOO_LONG_MESSAGE = "Input is too long. Please keep questions under 2,500 characters.";

/** Per-IP request timestamps (ms), oldest first. In-memory, so it is per server instance. */
const ipHits = new Map<string, number[]>();
let lastSweep = 0;

/** Drops IPs with no activity in the last 24 hours so the map cannot grow without bound. */
function sweepIpHits(now: number) {
  if (now - lastSweep < MINUTE_MS && ipHits.size < 5000) return;
  lastSweep = now;
  for (const [ip, hits] of ipHits) {
    if (!hits.length || now - hits[hits.length - 1] >= DAY_MS) ipHits.delete(ip);
  }
}

/** First address in x-forwarded-for (the original client), with sensible fallbacks. */
function clientIp(req: Request): string {
  const xff = req.headers.get("x-forwarded-for");
  const first = xff?.split(",")[0]?.trim();
  return first || req.headers.get("x-real-ip")?.trim() || "unknown";
}

/**
 * Records a request for this IP. Returns 0 if allowed, otherwise the number of seconds
 * until the blocking window frees up.
 */
function checkRateLimit(ip: string, now: number): number {
  sweepIpHits(now);
  const hits = (ipHits.get(ip) ?? []).filter((t) => now - t < DAY_MS);

  if (hits.length >= RATE_PER_DAY) {
    ipHits.set(ip, hits);
    return Math.max(1, Math.ceil((hits[0] + DAY_MS - now) / 1000));
  }

  const lastMinute = hits.filter((t) => now - t < MINUTE_MS);
  if (lastMinute.length >= RATE_PER_MINUTE) {
    ipHits.set(ip, hits);
    return Math.max(1, Math.ceil((lastMinute[0] + MINUTE_MS - now) / 1000));
  }

  hits.push(now);
  ipHits.set(ip, hits);
  return 0;
}

export async function POST(req: Request) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return fail("SERVER_ERROR", "Server is missing GEMINI_API_KEY.", 500);

  let body: Body;
  try {
    body = await req.json();
  } catch {
    return fail("BAD_REQUEST", "Invalid JSON body.", 400);
  }

       const { messages } = body ?? {};
    const rawSub = String(body?.subject ?? "").trim().toLowerCase();
    // Exact id first. The old 3-letter prefix match sent "aqa-chemistry" to "aqa-biology".
    const subject = (SUBJECTS.find((s) => s === rawSub) ?? SUBJECTS.find((s) => s.includes(rawSub.slice(0, 3))) ?? SUBJECTS[0]) as Subject;

  const marks = Math.max(0, Math.min(Number(body?.marks) || 0, 20));
  if (!SUBJECTS.includes(subject) || !Array.isArray(messages))
    return fail("BAD_REQUEST", "Invalid subject or messages.", 400);

  // ---- Layer 1: origin allow-list (only enforced when an Origin header is present) ----
  const origin = req.headers.get("origin");
  if (origin && !ALLOWED_ORIGIN_FRAGMENTS.some((f) => origin.toLowerCase().includes(f)))
    return fail("BAD_REQUEST", "Unauthorized origin.", 403);

  // ---- Layer 2: per-IP rate limiter (12 per 60 seconds, 80 per 24 hours) ----
  const retryIn = checkRateLimit(clientIp(req), Date.now());
  if (retryIn > 0)
    return fail("RATE_LIMITED", "Rate limit reached. Please take a short break and try again.", 429, retryIn);

  // ---- Layer 3: input size caps, and only the last 10 messages are ever forwarded ----
  const recent = messages.slice(-MAX_HISTORY_MESSAGES);
  const contentLength = (m: unknown): number => {
    const c = (m as { content?: unknown } | null)?.content;
    return typeof c === "string" ? c.length : 0;
  };
  const trimmedLength = (m: unknown): number => {
    const c = (m as { content?: unknown } | null)?.content;
    return typeof c === "string" ? c.trim().length : 0;
  };
  if (
    recent.some((m) => contentLength(m) > MAX_MESSAGE_CHARS) ||
    recent.reduce((sum, m) => sum + trimmedLength(m), 0) > MAX_PAYLOAD_CHARS
  )
    return fail("BAD_REQUEST", TOO_LONG_MESSAGE, 400);

  const history = recent
    .filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
    .slice(-12);
  const last = history[history.length - 1];
  if (!last || last.role !== "user") return fail("BAD_REQUEST", "Last message must be from the user.", 400);
  // One box now holds both question and attempt, so allow longer messages.
  if (history.some((m) => m.content.length > 16000)) return fail("BAD_REQUEST", "Message too long.", 400);

  // Only older clients send a separate studentAnswer; when present it is always marked.
  const studentAnswer = String(body.studentAnswer ?? "").slice(0, 8000);
  const forceMarking = !!studentAnswer.trim();
  const imgs = Array.isArray(body.images) ? body.images.slice(0, 4) : [];

  // Optional personalisation. Quotes and line breaks are removed so the name cannot break the prompt.
  const studentName = String(body.studentName ?? "")
    .replace(/["\r\n]+/g, " ")
    .trim()
    .slice(0, 32);

  const latest = stripContext(last.content);
  const previousReply = [...history].reverse().find((m) => m.role === "assistant")?.content ?? "";
  const grading =
    forceMarking || ATTEMPT.test(latest) || (SET_QUESTION.test(previousReply) && !NEW_REQUEST.test(latest));

  // Automatic off-spec detection on the latest message and any separate student answer.
  const offSpecTrigger = detectOffSpec(subjectKind(subject), `${latest}\n${studentAnswer}`);

  const model = pickModel({
    subject,
    marks,
    latest,
    previousReply,
    recentUserText: history
      .filter((m) => m.role === "user")
      .slice(-3)
      .map((m) => stripContext(m.content))
      .join("\n"),
    grading,
    hasImages: imgs.length > 0,
  });

  const contents = history.map((m, i) => ({
    role: m.role === "user" ? "user" : "model",
    parts: [
      {
        text:
          i === history.length - 1 && forceMarking
            ? `QUESTION:\n${m.content}\n\nMARKS AVAILABLE: ${marks || "infer from question"}\n\nSTUDENT ANSWER:\n${studentAnswer}`
            : m.content,
      },
    ] as Record<string, unknown>[],
  }));

  for (const i of imgs)
    contents[contents.length - 1].parts.push({
      inlineData: { mimeType: String(i.mimeType), data: String(i.data) },
    });

  try {
    const ai = new GoogleGenAI({ apiKey });

    // Builds the per-model config: STRONG uses LOW thinking and no temperature,
    // FAST uses MINIMAL thinking with an explicit temperature.
    const configFor = (m: ModelId) => {
      const base = {
        systemInstruction: persona(subject, marks, forceMarking, studentName, offSpecTrigger),
        responseMimeType: "application/json",
        responseSchema: schema,
      };
      return m === STRONG
        ? { ...base, thinkingConfig: { thinkingLevel: "LOW" } }
        : { ...base, thinkingConfig: { thinkingLevel: "MINIMAL" }, temperature: grading ? 0.2 : 0.4 };
    };

    // Races a single model call against a 20-second timeout.
    const callModel = (m: ModelId) =>
      Promise.race([
        ai.models.generateContent({
          model: m,
          contents,
          config: configFor(m) as never,
        }),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error("MODEL_TIMEOUT")), 20000),
        ),
      ]);

    let res: Awaited<ReturnType<typeof callModel>>;
    let usedModel: ModelId = model;
    try {
      res = await callModel(model);
    } catch (err) {
      if (model === FAST) throw err;
      console.error(`[mobic] ${model} failed, falling back to ${FAST}:`, err);
      usedModel = FAST;
      res = await callModel(FAST);
    }

    const parsed = parseExaminer(res.text ?? "");
    const data =
      parsed && shapeReply(forceMarking ? "marking" : parsed.intent, parsed.data, marksIn(latest) || marks);
           if (!data) return fail("BAD_RESPONSE", "The examiner's reply was malformed. Please try again.", 502);
    const d = data as unknown as Record<string, unknown>;
    const reply = [d.finalAnswer, d.answer, d.explanation, d.summary, ...(Array.isArray(d.steps) ? d.steps : [])].filter((v): v is string => typeof v === "string" && v.trim().length > 0).join("\n\n");

    return NextResponse.json({ ok: true, model: usedModel, data, reply });
  } catch (e) {
    if (isRateLimit(e)) {
      const s = retrySeconds(e);
      return fail(
        "RATE_LIMITED",
        `Mobic is busy right now. Please try again in ${s >= 60 ? `about ${Math.ceil(s / 60)} minute${s >= 120 ? "s" : ""}` : `${s} seconds`}.`,
        429,
        s,
      );
    }
    console.error("[mobic] Gemini error:", e);
    return fail("SERVER_ERROR", "Something went wrong reaching the examiner. Please try again shortly.", 500);
  }
}
