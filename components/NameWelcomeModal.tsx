"use client";

import {
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  type Ref,
} from "react";

export interface NameWelcomeModalProps {
  onSave: (name: string) => void;
}

type Stage = "welcome" | "name" | "features";
type Phase = "in" | "out" | "pre";
type Accent = "sky" | "emerald" | "amber" | "violet" | "cyan" | "rose";

const STORAGE_KEY = "mobic_student_name";
const MAX_NAME_LENGTH = 24;
const STEP_MS = 220;
const EASE = "cubic-bezier(0.16, 1, 0.3, 1)";

const ACCENTS: Record<Accent, string> = {
  sky: "#7A92F0",
  emerald: "#34D399",
  amber: "#FBBF24",
  violet: "#A78BFA",
  cyan: "#22D3EE",
  rose: "#FB7185",
};

interface FeatureItem {
  id: string;
  accent: Accent;
  eyebrow: string;
  title: string;
  subtitle: string;
  description: string;
  pills: string[];
  icon: ReactNode;
}

const FEATURES: FeatureItem[] = [
  {
    id: "ask-ai",
    accent: "sky",
    eyebrow: "01 / 06 · AI examiner",
    title: "Ask AI — Mark-Scheme Precision",
    subtitle: "Line-by-line AQA/Edexcel grading and examiner trap alerts",
    description:
      "Paste any exam question or upload a photo of your handwritten working for line-by-line AQA/Edexcel grading and examiner trap alerts.",
    pills: ["Photo handwriting recognition", "Instant examiner trap alerts"],
    icon: (
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2" />
        <path d="m8.5 12.5 2.5 2.5 4.5-5.5" />
      </svg>
    ),
  },
  {
    id: "exam-papers",
    accent: "emerald",
    eyebrow: "02 / 06 · Exam papers",
    title: "Exam Papers & Grade Predictor",
    subtitle: "Bespoke 1–20 question papers with live A*–U tracking",
    description:
      "Generate bespoke 1–20 question topic papers across Biology, Chemistry, and Maths with built-in diagrams, step-by-step mark schemes, and live 2026 A*–U grade tracking.",
    pills: ["Custom topic & mark weighting", "Live A*–U average tracking"],
    icon: (
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
        <path d="M14 3v5h5M9 17v-2M12 17v-5M15 17v-3.5" />
      </svg>
    ),
  },
  {
    id: "speed-blitz",
    accent: "amber",
    eyebrow: "03 / 06 · Speed blitz",
    title: "Speed Blitz — Recall Arcade",
    subtitle: "60s Sprint & 3-Lives Sudden Death across 300 questions",
    description:
      "Test your exam instincts under pressure in 60s Sprint or 3-Lives Sudden Death across 300 rapid-fire A-Level questions, with 1-click “Ask AI Why” explanations on any miss.",
    pills: ["60s Sprint & 3-Lives modes", "1-click AI tutor explanations"],
    icon: (
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M13 2.5 4.5 13.5H11l-1 8 8.5-11H12z" />
      </svg>
    ),
  },
  {
    id: "revision-chess",
    accent: "violet",
    eyebrow: "04 / 06 · Revision chess",
    title: "Revision Chess",
    subtitle: "Answer-to-move A-Level chess with 3 lives and adaptive ELO bots",
    description:
      "Solve A-Level STEM recall prompts to unlock moves on the board, balancing 3 lives against adaptive ELO bots as tactical pressure builds.",
    pills: ["Answer-to-move A-Level chess", "3 lives & adaptive ELO bots"],
    icon: (
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M9 18h6M10 18l1-5-2-2.5 1.5-2.5L9.5 6 12 4l2.5 2-1 2 1.5 2.5L13 13l1 5" />
        <path d="M7.5 20.5h9" />
      </svg>
    ),
  },
  {
    id: "flashcards",
    accent: "cyan",
    eyebrow: "05 / 06 · Flashcards",
    title: "Flashcards",
    subtitle: "Custom topic decks, AI card generation, and inline tutor explanations",
    description:
      "Drill active recall with custom topic decks, instant AI card generation from notes or specs, and inline tutor explanations whenever a concept needs unpacking.",
    pills: ["Custom topic decks & AI generation", "Inline tutor explanations"],
    icon: (
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <rect x="3" y="6" width="14" height="12" rx="2" />
        <path d="M7 4h12a2 2 0 0 1 2 2v10" />
        <path d="M7 12h6M10 9v6" />
      </svg>
    ),
  },
  {
    id: "required-practicals",
    accent: "rose",
    eyebrow: "06 / 06 · Required practicals",
    title: "Required Practicals",
    subtitle: "All 24 AQA Biology and Chemistry practicals with video walkthroughs, printable lab notebook, and AI help",
    description:
      "Master all 24 AQA Biology and Chemistry required practicals with guided video walkthroughs, a printable lab notebook, and on-demand AI help for apparatus, controls, and uncertainties.",
    pills: ["24 AQA Bio & Chem practicals", "Video walkthroughs & printable lab notebook"],
    icon: (
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M9 3h6M10 3v6.5L5.5 17.5A2 2 0 0 0 7.25 20.5h9.5a2 2 0 0 0 1.75-3L14 9.5V3" />
        <path d="M7.5 15h9" />
      </svg>
    ),
  },
];

const SLIDES = FEATURES;

const GLOBAL_CSS = `
@keyframes mobicFadeIn { from { opacity: 0; } to { opacity: 1; } }
@keyframes mobicFadeOut { from { opacity: 1; } to { opacity: 0; } }
@keyframes mobicCardIn {
  from { opacity: 0; transform: translateY(14px) scale(0.95); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}
@keyframes mobicCardOut {
  from { opacity: 1; transform: translateY(0) scale(1); }
  to { opacity: 0; transform: translateY(8px) scale(0.97); }
}
@keyframes mobicPulse {
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: 0.45; transform: scale(0.78); }
}
[data-mobic-welcome], [data-mobic-welcome] * { box-sizing: border-box; }
[data-mobic-welcome] input::placeholder { color: #55607A; opacity: 1; }
@media (prefers-reduced-motion: reduce) {
  [data-mobic-welcome], [data-mobic-welcome] * { animation: none !important; transition: none !important; }
}
`;

const styles = {
  overlay: {
    position: "fixed",
    inset: 0,
    zIndex: 9999,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(4, 6, 11, 0.86)",
    backdropFilter: "blur(10px)",
    WebkitBackdropFilter: "blur(10px)",
    colorScheme: "dark",
  },
  card: {
    position: "relative",
    display: "flex",
    flexDirection: "column",
    width: "min(440px, 92vw)",
    height: "min(440px, 92vw)",
    // Square wherever there is room; grows a little on narrow phones so nothing is cramped.
    minHeight: "min(440px, 92dvh)",
    maxHeight: "92dvh",
    overflow: "hidden",
    padding: "20px",
    borderRadius: "24px",
    backgroundColor: "#0E1630",
    border: "1px solid rgba(255, 255, 255, 0.08)",
    boxShadow:
      "0 1px 0 rgba(255,255,255,0.04) inset, 0 2px 6px rgba(0,0,0,0.4), 0 18px 40px rgba(0,0,0,0.45), 0 48px 100px rgba(0,0,0,0.55)",
    color: "#E6EAF2",
    outline: "none",
    textAlign: "left",
  },
  topBar: {
    position: "relative",
    display: "flex",
    flexShrink: 0,
    alignItems: "center",
    justifyContent: "space-between",
  },
  brandPill: {
    display: "inline-flex",
    alignItems: "center",
    gap: "8px",
    height: "28px",
    padding: "0 12px",
    borderRadius: "999px",
    border: "1px solid rgba(255, 255, 255, 0.08)",
    backgroundColor: "#141E3D",
    fontSize: "10.5px",
    fontWeight: 600,
    letterSpacing: "0.16em",
    color: "#AEB7C9",
  },
  close: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    width: "32px",
    height: "32px",
    borderRadius: "10px",
    border: "1px solid rgba(255, 255, 255, 0.08)",
    backgroundColor: "#141E3D",
    color: "#8A94A8",
    fontSize: "13px",
  },
  scroll: {
    display: "flex",
    flex: 1,
    flexDirection: "column",
    minHeight: 0,
    overflowX: "hidden",
    overflowY: "auto",
    padding: "0 4px",
  },
  centred: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    margin: "auto 0",
    padding: "12px 0",
    textAlign: "center",
  },
  eyebrow: {
    margin: 0,
    fontSize: "13px",
    fontWeight: 600,
    letterSpacing: "0",
    textTransform: "none",
  },
  headline: {
    margin: 0,
    fontWeight: 600,
    letterSpacing: "-0.025em",
    lineHeight: 1.2,
    color: "#F8FAFC",
  },
  body: {
    margin: 0,
    fontSize: "13.5px",
    lineHeight: 1.6,
    color: "#98A2B6",
  },
  featureGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
    gap: "8px",
    width: "100%",
    marginTop: "12px",
  },
  featureCard: {
    display: "flex",
    flexDirection: "column",
    gap: "4px",
    padding: "9px 10px",
    borderRadius: "12px",
    border: "1px solid rgba(255, 255, 255, 0.08)",
    backgroundColor: "#141E3D",
    textAlign: "left",
    minWidth: 0,
  },
  primary: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    height: "42px",
    padding: "0 20px",
    borderRadius: "12px",
    border: "1px solid rgba(255, 255, 255, 0.18)",
    backgroundImage: "linear-gradient(180deg, #8DA2F5 0%, #5B7BF0 55%, #4A68D8 100%)",
    boxShadow: "0 1px 0 rgba(255,255,255,0.3) inset, 0 6px 20px rgba(122,146,240,0.22)",
    color: "#FFFFFF",
    fontSize: "13.5px",
    fontWeight: 600,
  },
  primaryHover: {
    filter: "brightness(1.07)",
    boxShadow: "0 1px 0 rgba(255,255,255,0.3) inset, 0 8px 28px rgba(122,146,240,0.36)",
  },
  launch: {
    backgroundImage: "linear-gradient(180deg, #6EE7B7 0%, #34D399 55%, #10B981 100%)",
    boxShadow: "0 1px 0 rgba(255,255,255,0.3) inset, 0 6px 20px rgba(52,211,153,0.24)",
    color: "#03150E",
  },
  launchHover: {
    filter: "brightness(1.07)",
    boxShadow: "0 1px 0 rgba(255,255,255,0.3) inset, 0 8px 28px rgba(52,211,153,0.4)",
  },
  ghost: {
    display: "inline-flex",
    alignItems: "center",
    height: "42px",
    padding: "0 8px",
    borderRadius: "10px",
    border: "none",
    backgroundColor: "transparent",
    color: "#8A94A8",
    fontSize: "13px",
    fontWeight: 500,
  },
  row: {
    display: "flex",
    flexShrink: 0,
    alignItems: "center",
    justifyContent: "space-between",
    gap: "12px",
  },
} satisfies Record<string, CSSProperties>;

const cleanName = (value: string): string =>
  value.trim().replace(/\s+/g, " ").slice(0, MAX_NAME_LENGTH).trim();

const storeName = (value: string): void => {
  try {
    window.localStorage.setItem(STORAGE_KEY, value);
  } catch {
    // Storage may be blocked; onboarding should still work.
  }
};

type PressableProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "style"> & {
  base: CSSProperties;
  hover?: CSSProperties;
  buttonRef?: Ref<HTMLButtonElement>;
};

/** A button with hover, pressed, disabled and keyboard-focus states, all inline. */
function Pressable({ base, hover, buttonRef, disabled, children, ...rest }: PressableProps) {
  const [hovered, setHovered] = useState(false);
  const [pressed, setPressed] = useState(false);
  const [ring, setRing] = useState(false);

  return (
    <button
      {...rest}
      ref={buttonRef}
      disabled={disabled}
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse") setHovered(true);
      }}
      onPointerLeave={() => {
        setHovered(false);
        setPressed(false);
      }}
      onPointerDown={() => setPressed(true)}
      onPointerUp={() => setPressed(false)}
      onPointerCancel={() => setPressed(false)}
      onFocus={(e) => setRing(e.currentTarget.matches(":focus-visible"))}
      onBlur={() => setRing(false)}
      style={{
        margin: 0,
        fontFamily: "inherit",
        lineHeight: 1,
        whiteSpace: "nowrap",
        cursor: "pointer",
        outline: "none",
        WebkitTapHighlightColor: "transparent",
        transition: `filter 160ms ease, box-shadow 160ms ease, color 160ms ease, background-color 160ms ease, opacity 160ms ease, transform 160ms ${EASE}`,
        ...base,
        ...(hovered && !disabled ? hover : null),
        ...(pressed && !disabled ? { transform: "scale(0.97)" } : null),
        ...(disabled ? { opacity: 0.4, cursor: "not-allowed", boxShadow: "none" } : null),
        ...(ring ? { outline: "2px solid #A9BAFF", outlineOffset: "2px" } : null),
      }}
    >
      {children}
    </button>
  );
}

export default function NameWelcomeModal({ onSave }: NameWelcomeModalProps) {
  const [stage, setStage] = useState<Stage>("welcome");
  const [slide, setSlide] = useState(0);
  const [name, setName] = useState("");
  const [phase, setPhase] = useState<Phase>("in");
  const [direction, setDirection] = useState<1 | -1>(1);
  const [changingStage, setChangingStage] = useState(false);
  const [closing, setClosing] = useState(false);
  const [inputFocused, setInputFocused] = useState(false);
  const [logoOk, setLogoOk] = useState(true);

  const cardRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const busyRef = useRef(false);
  const closingRef = useRef(false);
  const stepTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const frameRef = useRef<number | null>(null);

  const cleaned = cleanName(name);
  const current = SLIDES[slide];
  const accentKey: Accent = stage === "features" ? current.accent : "sky";
  const accent = ACCENTS[accentKey];
  const isLast = slide === SLIDES.length - 1;

  const clearStepTimers = () => {
    if (stepTimerRef.current !== null) window.clearTimeout(stepTimerRef.current);
    if (frameRef.current !== null) window.cancelAnimationFrame(frameRef.current);
  };

  /** Glides the current content out, swaps it, then glides the new content in. */
  const go = (update: () => void, dir: 1 | -1, isStageChange = false) => {
    if (busyRef.current || closingRef.current) return;
    busyRef.current = true;
    setDirection(dir);
    setChangingStage(isStageChange);
    setPhase("out");

    stepTimerRef.current = window.setTimeout(() => {
      update();
      setPhase("pre");
      // Two frames: let the starting position paint before transitioning from it.
      frameRef.current = window.requestAnimationFrame(() => {
        frameRef.current = window.requestAnimationFrame(() => {
          setPhase("in");
          setChangingStage(false);
          busyRef.current = false;
        });
      });
    }, STEP_MS);
  };

  const finish = () => {
    if (closingRef.current) return;
    closingRef.current = true;
    clearStepTimers();
    storeName(cleaned);
    setClosing(true);
    closeTimerRef.current = window.setTimeout(() => onSave(cleaned), STEP_MS);
  };

  const showName = (dir: 1 | -1) => go(() => setStage("name"), dir, true);

  const showTour = (nextName: string) =>
    go(
      () => {
        setName(nextName);
        setSlide(0);
        setStage("features");
      },
      1,
      true
    );

  const goToSlide = (index: number) => {
    if (index === slide || index < 0 || index >= SLIDES.length) return;
    go(() => setSlide(index), index > slide ? 1 : -1);
  };

  const back = () => {
    if (slide === 0) showName(-1);
    else goToSlide(slide - 1);
  };

  const submitName = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!cleaned || busyRef.current || closingRef.current) return;
    storeName(cleaned);
    showTour(cleaned);
  };

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      finish();
      return;
    }

    if (event.key === "Tab" && cardRef.current) {
      const items = Array.from(
        cardRef.current.querySelectorAll<HTMLElement>(
          "button:not([disabled]), input:not([disabled])"
        )
      );
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || active === cardRef.current)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
      return;
    }

    if (stage === "features") {
      if (event.key === "ArrowRight") goToSlide(slide + 1);
      if (event.key === "ArrowLeft") goToSlide(slide - 1);
    }

    // Enter moves forward when no control inside the card has focus.
    if (event.key === "Enter" && event.target === cardRef.current && !event.repeat) {
      event.preventDefault();
      if (stage === "welcome") showName(1);
      else if (stage === "features") {
        if (isLast) finish();
        else goToSlide(slide + 1);
      }
    }
  };

  useEffect(() => {
    return () => {
      if (stepTimerRef.current !== null) window.clearTimeout(stepTimerRef.current);
      if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
      if (frameRef.current !== null) window.cancelAnimationFrame(frameRef.current);
    };
  }, []);

  useEffect(() => {
    if (stage === "name") {
      inputRef.current?.focus({ preventScroll: true });
      return;
    }
    const card = cardRef.current;
    if (card && (document.activeElement === document.body || !card.contains(document.activeElement))) {
      card.focus({ preventScroll: true });
    }
  }, [stage, slide]);

  const motion: CSSProperties = {
    display: "flex",
    flex: 1,
    flexDirection: "column",
    minHeight: 0,
    opacity: phase === "in" ? 1 : 0,
    transform:
      phase === "in"
        ? "translateY(0) scale(1)"
        : `translateY(${(phase === "out" ? -direction : direction) * 10}px) scale(0.98)`,
    transition:
      phase === "pre"
        ? "none"
        : `opacity ${STEP_MS}ms ${EASE}, transform ${STEP_MS}ms ${EASE}`,
    pointerEvents: phase === "in" ? "auto" : "none",
  };

  return (
    <div
      data-mobic-welcome=""
      style={{
        ...styles.overlay,
        animation: closing
          ? `mobicFadeOut ${STEP_MS}ms ease both`
          : "mobicFadeIn 260ms ease both",
        pointerEvents: closing ? "none" : "auto",
      }}
    >
      <style dangerouslySetInnerHTML={{ __html: GLOBAL_CSS }} />

      <div
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="mobic-welcome-title"
        tabIndex={-1}
        onKeyDown={handleKeyDown}
        style={{
          ...styles.card,
          animation: closing
            ? `mobicCardOut ${STEP_MS}ms ${EASE} both`
            : `mobicCardIn 480ms ${EASE} both`,
        }}
      >
        {/* Accent glow and hairline, cross-faded between slides */}
        {(Object.keys(ACCENTS) as Accent[]).map((key) => (
          <div
            key={key}
            aria-hidden="true"
            style={{
              position: "absolute",
              inset: 0,
              pointerEvents: "none",
              opacity: key === accentKey ? 1 : 0,
              transition: "opacity 420ms ease",
              backgroundImage: `linear-gradient(90deg, transparent 8%, ${ACCENTS[key]}B3 50%, transparent 92%), radial-gradient(120% 70% at 50% 0%, ${ACCENTS[key]}21 0%, ${ACCENTS[key]}0A 40%, transparent 72%)`,
              backgroundSize: "100% 1px, 100% 100%",
              backgroundRepeat: "no-repeat",
            }}
          />
        ))}

        <div style={styles.topBar}>
          <span style={styles.brandPill}>
            <span
              aria-hidden="true"
              style={{
                width: "6px",
                height: "6px",
                borderRadius: "999px",
                backgroundColor: accent,
                boxShadow: `0 0 10px ${accent}`,
                animation: "mobicPulse 2.2s ease-in-out infinite",
                transition: "background-color 300ms ease",
              }}
            />
            Mobic AI
          </span>
          <Pressable
            type="button"
            onClick={finish}
            aria-label="Close"
            base={styles.close}
            hover={{ backgroundColor: "rgba(255, 255, 255, 0.08)", color: "#F8FAFC" }}
          >
            ✕
          </Pressable>
        </div>

        <div style={{ ...motion, position: "relative" }}>
          {stage === "welcome" && (
            <>
              <div style={styles.scroll}>
                <div style={styles.centred}>
                  {logoOk && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src="/logo.png"
                      alt=""
                      onError={() => setLogoOk(false)}
                      style={{
                        display: "block",
                        height: "44px",
                        width: "auto",
                        marginBottom: "18px",
                        objectFit: "contain",
                      }}
                    />
                  )}
                  <p
                    style={{
                      ...styles.eyebrow,
                      padding: "6px 11px",
                      borderRadius: "999px",
                      border: "1px solid rgba(122, 146, 240, 0.26)",
                      backgroundColor: "rgba(122, 146, 240, 0.08)",
                      color: "#A9BAFF",
                    }}
                  >
                    AQA · Edexcel · A-Level STEM
                  </p>
                  <h2
                    id="mobic-welcome-title"
                    style={{
                      ...styles.headline,
                      maxWidth: "340px",
                      marginTop: "16px",
                      fontSize: "27px",
                    }}
                  >
                    Welcome to Mobic, let&apos;s get you started.
                  </h2>
                  <p style={{ ...styles.body, maxWidth: "350px", marginTop: "12px" }}>
                    Mark-scheme AI tutoring, bespoke exam papers and high-speed recall drills,
                    built for A-Level Biology, Chemistry and Mathematics.
                  </p>
                </div>
              </div>
              <Pressable
                type="button"
                onClick={() => showName(1)}
                base={{ ...styles.primary, width: "100%", flexShrink: 0 }}
                hover={styles.primaryHover}
              >
                Get Started →
              </Pressable>
            </>
          )}

          {stage === "name" && (
            <form
              onSubmit={submitName}
              style={{ display: "flex", flex: 1, flexDirection: "column", minHeight: 0, margin: 0 }}
            >
              <div style={styles.scroll}>
                <div style={{ margin: "auto 0", padding: "12px 0" }}>
                  <p style={{ ...styles.eyebrow, color: "#A9BAFF" }}>Step 1 of 2 · Personalise</p>
                  <h2
                    id="mobic-welcome-title"
                    style={{ ...styles.headline, marginTop: "12px", fontSize: "26px" }}
                  >
                    <label htmlFor="mobic-first-name">What is your name?</label>
                  </h2>
                  <p style={{ ...styles.body, marginTop: "8px" }}>
                    We&apos;ll use your first name to personalise your welcome to Mobic.
                  </p>
                  <input
                    ref={inputRef}
                    id="mobic-first-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    onFocus={() => setInputFocused(true)}
                    onBlur={() => setInputFocused(false)}
                    maxLength={MAX_NAME_LENGTH}
                    autoComplete="given-name"
                    autoCapitalize="words"
                    spellCheck={false}
                    enterKeyHint="next"
                    placeholder="Your first name"
                    style={{
                      display: "block",
                      width: "100%",
                      height: "50px",
                      margin: "20px 0 0",
                      padding: "0 16px",
                      borderRadius: "14px",
                      border: `1px solid ${
                        inputFocused ? "rgba(122, 146, 240, 0.7)" : "rgba(148, 163, 184, 0.18)"
                      }`,
                      backgroundColor: "#0B1226",
                      boxShadow: inputFocused
                        ? "0 0 0 4px rgba(122, 146, 240, 0.14)"
                        : "0 1px 2px rgba(0,0,0,0.4) inset",
                      color: "#F8FAFC",
                      caretColor: "#7A92F0",
                      fontFamily: "inherit",
                      fontSize: "16px",
                      outline: "none",
                      transition: "border-color 180ms ease, box-shadow 180ms ease",
                    }}
                  />
                </div>
              </div>
              <div style={styles.row}>
                <Pressable
                  type="button"
                  onClick={() => showTour("")}
                  base={styles.ghost}
                  hover={{ color: "#F8FAFC", textDecoration: "underline" }}
                >
                  Skip for now
                </Pressable>
                <Pressable
                  type="submit"
                  disabled={!cleaned}
                  base={styles.primary}
                  hover={styles.primaryHover}
                >
                  Continue →
                </Pressable>
              </div>
            </form>
          )}

          {stage === "features" && (
            <div style={styles.scroll} aria-live="polite">
              <div style={{ margin: "auto 0", padding: "12px 0" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                  <span
                    style={{
                      display: "inline-flex",
                      flexShrink: 0,
                      alignItems: "center",
                      justifyContent: "center",
                      width: "46px",
                      height: "46px",
                      borderRadius: "14px",
                      border: `1px solid ${accent}40`,
                      backgroundColor: `${accent}14`,
                      boxShadow: `0 8px 24px ${accent}1F`,
                      color: accent,
                    }}
                  >
                    {current.icon}
                  </span>
                  <p style={{ ...styles.eyebrow, color: accent }}>{current.eyebrow}</p>
                </div>

                {slide === 0 && cleaned && (
                  <p
                    style={{
                      ...styles.body,
                      marginTop: "14px",
                      marginBottom: "-10px",
                      color: "#A9BAFF",
                      fontWeight: 500,
                      overflowWrap: "anywhere",
                    }}
                  >
                    Welcome aboard, {cleaned}
                  </p>
                )}

                <h2
                  id="mobic-welcome-title"
                  style={{ ...styles.headline, marginTop: "14px", fontSize: "22px" }}
                >
                  {current.title}
                </h2>
                <p style={{ ...styles.body, marginTop: "8px" }}>{current.description}</p>

                <ul
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    gap: "7px",
                    margin: "14px 0 0",
                    padding: 0,
                    listStyle: "none",
                  }}
                >
                  {current.pills.map((pill) => (
                    <li
                      key={pill}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "6px",
                        padding: "6px 10px",
                        borderRadius: "999px",
                        border: "1px solid rgba(255, 255, 255, 0.08)",
                        backgroundColor: "#141E3D",
                        color: "#C5CDDC",
                        fontSize: "11.5px",
                        fontWeight: 500,
                        lineHeight: 1.2,
                      }}
                    >
                      <span aria-hidden="true" style={{ color: accent }}>
                        ✓
                      </span>
                      {pill}
                    </li>
                  ))}
                </ul>

                <div style={styles.featureGrid} role="list" aria-label="All Mobic AI features">
                  {FEATURES.map((item, idx) => {
                    const active = idx === slide;
                    const itemAccent = ACCENTS[item.accent];
                    return (
                      <div
                        key={item.id}
                        role="listitem"
                        style={{
                          ...styles.featureCard,
                          borderColor: active
                            ? `${itemAccent}66`
                            : "rgba(255, 255, 255, 0.08)",
                          backgroundColor: active ? "#141E3D" : "#0B1226",
                          boxShadow: active ? `0 0 0 1px ${itemAccent}26 inset` : "none",
                          transition: `border-color 220ms ${EASE}, background-color 220ms ${EASE}, box-shadow 220ms ${EASE}`,
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "7px",
                            minWidth: 0,
                          }}
                        >
                          <span
                            style={{
                              display: "inline-flex",
                              flexShrink: 0,
                              alignItems: "center",
                              justifyContent: "center",
                              width: "24px",
                              height: "24px",
                              borderRadius: "7px",
                              border: `1px solid ${itemAccent}40`,
                              backgroundColor: `${itemAccent}14`,
                              color: itemAccent,
                            }}
                          >
                            {item.icon}
                          </span>
                          <span
                            style={{
                              fontSize: "11.5px",
                              fontWeight: 600,
                              color: "#F8FAFC",
                              lineHeight: 1.25,
                              overflowWrap: "anywhere",
                            }}
                          >
                            {item.title}
                          </span>
                        </div>
                        <span
                          style={{
                            fontSize: "10.5px",
                            lineHeight: 1.4,
                            color: "#98A2B6",
                            overflowWrap: "anywhere",
                          }}
                        >
                          {item.subtitle}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Kept outside the sliding area so the progress pill can expand smoothly */}
        {stage === "features" && (
          <div
            style={{
              position: "relative",
              flexShrink: 0,
              animation: "mobicFadeIn 320ms ease both",
            }}
          >
            <div
              style={{
                opacity: changingStage && phase !== "in" ? 0 : 1,
                transition: `opacity ${STEP_MS}ms ${EASE}`,
              }}
            >
              <div style={{ display: "flex", justifyContent: "center", marginBottom: "8px" }}>
                {SLIDES.map((item, index) => (
                  <Pressable
                    key={item.title}
                    type="button"
                    onClick={() => goToSlide(index)}
                    aria-label={`Go to feature ${index + 1}: ${item.title}`}
                    aria-current={index === slide ? "step" : undefined}
                    base={{
                      display: "inline-flex",
                      alignItems: "center",
                      height: "22px",
                      padding: "0 3px",
                      borderRadius: "999px",
                      border: "none",
                      backgroundColor: "transparent",
                    }}
                    hover={{ filter: "brightness(1.5)" }}
                  >
                    <span
                      style={{
                        display: "block",
                        width: index === slide ? "24px" : "7px",
                        height: "7px",
                        borderRadius: "999px",
                        backgroundColor:
                          index === slide ? ACCENTS[item.accent] : "rgba(148, 163, 184, 0.3)",
                        transition: `width 360ms ${EASE}, background-color 360ms ${EASE}`,
                      }}
                    />
                  </Pressable>
                ))}
              </div>

              <div style={styles.row}>
                <Pressable
                  type="button"
                  onClick={back}
                  base={styles.ghost}
                  hover={{ color: "#F8FAFC" }}
                >
                  ← Back
                </Pressable>
                {isLast ? (
                  <Pressable
                    key="launch"
                    type="button"
                    onClick={finish}
                    base={{ ...styles.primary, ...styles.launch }}
                    hover={styles.launchHover}
                  >
                    Launch Mobic AI ✓
                  </Pressable>
                ) : (
                  <Pressable
                    key="next"
                    type="button"
                    onClick={() => goToSlide(slide + 1)}
                    base={styles.primary}
                    hover={styles.primaryHover}
                  >
                    Next →
                  </Pressable>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
