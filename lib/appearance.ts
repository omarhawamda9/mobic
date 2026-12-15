/**
 * Appearance: themes, colour themes (accents), colour-blind-safe colours and the accessibility settings.
 *
 * GENERATED TOKEN VALUES: every theme/accent/semantic combination below was checked by script for WCAG contrast
 * (text 4.5:1, high contrast 7:1, field borders and focus rings 3:1) before being written here. If you change a
 * colour, re-check it; do not eyeball it.
 */

export type ThemeChoice = "auto" | "light" | "dark" | "contrast" | "warm";
export type ResolvedTheme = "light" | "dark" | "contrast" | "warm";
export type Accent = "indigo" | "teal" | "rose" | "violet" | "amber" | "graphite";
export type FontChoice = "default" | "atkinson" | "lexend";
export type MotionChoice = "system" | "reduce" | "full";

export interface Appearance {
  theme: ThemeChoice;
  accent: Accent;
  /** Replaces red/green cues with blue/orange (Okabe-Ito based). Works with every theme. */
  colourSafe: boolean;
  /** 0 = 100%, 1 = 115%, 2 = 130%, 3 = 150%. */
  textSize: 0 | 1 | 2 | 3;
  /** Looser line, letter and word spacing. */
  spacing: boolean;
  font: FontChoice;
  motion: MotionChoice;
  /** Extra time on timed papers, percent. */
  extraTime: 0 | 25 | 50;
  /** Read-aloud speed, 0.7 to 1.3. */
  speechRate: number;
  /** Read-aloud voice name; empty means the best available en-GB voice. */
  speechVoice: string;
}

export const DEFAULT_APPEARANCE: Appearance = {
  theme: "auto",
  accent: "indigo",
  colourSafe: false,
  textSize: 0,
  spacing: false,
  font: "default",
  motion: "system",
  extraTime: 0,
  speechRate: 1,
  speechVoice: "",
};

export const APPEARANCE_KEY = "mobic.appearance.v1";
export const TEXT_ZOOM = [1, 1.15, 1.3, 1.5] as const;
export const TEXT_SIZE_LABELS = ["Standard", "Large", "Larger", "Largest"] as const;

export const THEME_OPTIONS: { id: ThemeChoice; label: string; hint: string }[] = [
  { id: "auto", label: "Auto", hint: "Matches your device" },
  { id: "light", label: "Light", hint: "Bright and clean" },
  { id: "dark", label: "Dark", hint: "Easy on the eyes at night" },
  { id: "contrast", label: "High contrast", hint: "Black and white, extra clear" },
  { id: "warm", label: "Warm", hint: "Soft cream, low glare" },
];

export const ACCENT_OPTIONS: { id: Accent; label: string; swatch: string }[] = [
  { id: "indigo", label: "Indigo", swatch: "#4C6EF5" },
  { id: "teal", label: "Teal", swatch: "#0D9488" },
  { id: "rose", label: "Rose", swatch: "#E11D48" },
  { id: "violet", label: "Violet", swatch: "#7C3AED" },
  { id: "amber", label: "Amber", swatch: "#D97706" },
  { id: "graphite", label: "Graphite", swatch: "#475569" },
];

const BASE: Record<ResolvedTheme, Record<string, string>> = {
  "dark": {
    "colorScheme": "dark",
    "--m-canvas": "#0B1226",
    "--m-sidebar": "#0E1630",
    "--m-surface": "#141E3D",
    "--m-text": "#ECECEF",
    "--m-heading": "#FFFFFF",
    "--m-muted": "#B4B8C4",
    "--m-faint": "#9AA2B8",
    "--m-border": "rgba(157,180,255,0.16)",
    "--m-border-strong": "rgba(255,255,255,0.22)",
    "--m-divider": "rgba(255,255,255,0.08)",
    "--m-box": "#1A2447",
    "--m-track": "rgba(255,255,255,0.10)",
    "--m-code-bg": "#0B1226",
    "--m-btn": "#ECECEF",
    "--m-btn-text": "#09090B",
    "--m-field": "#7C86A8",
    "--m-error-bg": "#2A1414",
    "--m-error-border": "#5B2626",
    "--m-error-text": "#FCA5A5"
  },
  "light": {
    "colorScheme": "light",
    "--m-canvas": "#F4F6FB",
    "--m-sidebar": "#FFFFFF",
    "--m-surface": "#FFFFFF",
    "--m-text": "#111827",
    "--m-heading": "#111827",
    "--m-muted": "#374151",
    "--m-faint": "#5B6270",
    "--m-border": "rgba(17,24,39,0.14)",
    "--m-border-strong": "rgba(17,24,39,0.35)",
    "--m-divider": "rgba(17,24,39,0.10)",
    "--m-box": "#E9EEF8",
    "--m-track": "rgba(17,24,39,0.10)",
    "--m-code-bg": "#F3F4F6",
    "--m-btn": "#111827",
    "--m-btn-text": "#FFFFFF",
    "--m-field": "#6B7280",
    "--m-error-bg": "#FEF2F2",
    "--m-error-border": "#FECACA",
    "--m-error-text": "#991B1B"
  },
  "contrast": {
    "colorScheme": "dark",
    "--m-canvas": "#000000",
    "--m-sidebar": "#000000",
    "--m-surface": "#0A0A0A",
    "--m-text": "#FFFFFF",
    "--m-heading": "#FFFFFF",
    "--m-muted": "#EDEDED",
    "--m-faint": "#D4D4D4",
    "--m-border": "rgba(255,255,255,0.75)",
    "--m-border-strong": "#FFFFFF",
    "--m-divider": "rgba(255,255,255,0.45)",
    "--m-box": "#141414",
    "--m-track": "rgba(255,255,255,0.35)",
    "--m-code-bg": "#000000",
    "--m-btn": "#FFFFFF",
    "--m-btn-text": "#000000",
    "--m-field": "#FFFFFF",
    "--m-error-bg": "#000000",
    "--m-error-border": "#FF8A8A",
    "--m-error-text": "#FFB3B3"
  },
  "warm": {
    "colorScheme": "light",
    "--m-canvas": "#FBF4E6",
    "--m-sidebar": "#FFF9EC",
    "--m-surface": "#FFFDF7",
    "--m-text": "#2B2118",
    "--m-heading": "#1F1710",
    "--m-muted": "#4A3E31",
    "--m-faint": "#66574A",
    "--m-border": "rgba(43,33,24,0.18)",
    "--m-border-strong": "rgba(43,33,24,0.42)",
    "--m-divider": "rgba(43,33,24,0.12)",
    "--m-box": "#F3E9D5",
    "--m-track": "rgba(43,33,24,0.12)",
    "--m-code-bg": "#F6ECD8",
    "--m-btn": "#2B2118",
    "--m-btn-text": "#FFFDF7",
    "--m-field": "#7A6A58",
    "--m-error-bg": "#FDEEE8",
    "--m-error-border": "#F2C4B3",
    "--m-error-text": "#8A2A0F"
  }
};

const SEMANTIC: Record<string, Record<string, string>> = {
  "dark.default": {
    "--m-good": "#86EFAC",
    "--m-bad": "#FCA5A5",
    "--m-good-bg": "rgba(134, 239, 172, 0.14)",
    "--m-bad-bg": "rgba(252, 165, 165, 0.14)",
    "--m-good-border": "rgba(134, 239, 172, 0.45)",
    "--m-bad-border": "rgba(252, 165, 165, 0.45)",
    "--m-warn": "#FCD34D",
    "--m-mark-rgb": "248 113 113",
    "--m-ok-rgb": "74 222 128"
  },
  "dark.safe": {
    "--m-good": "#7CC4F0",
    "--m-bad": "#FFB86B",
    "--m-good-bg": "rgba(124, 196, 240, 0.14)",
    "--m-bad-bg": "rgba(255, 184, 107, 0.14)",
    "--m-good-border": "rgba(124, 196, 240, 0.45)",
    "--m-bad-border": "rgba(255, 184, 107, 0.45)",
    "--m-warn": "#FCD34D",
    "--m-mark-rgb": "86 180 233",
    "--m-ok-rgb": "86 180 233"
  },
  "light.default": {
    "--m-good": "#166534",
    "--m-bad": "#991B1B",
    "--m-good-bg": "rgba(22, 101, 52, 0.14)",
    "--m-bad-bg": "rgba(153, 27, 27, 0.14)",
    "--m-good-border": "rgba(22, 101, 52, 0.45)",
    "--m-bad-border": "rgba(153, 27, 27, 0.45)",
    "--m-warn": "#92400E",
    "--m-mark-rgb": "198 40 40",
    "--m-ok-rgb": "21 128 61"
  },
  "light.safe": {
    "--m-good": "#005A8D",
    "--m-bad": "#8A4200",
    "--m-good-bg": "rgba(0, 90, 141, 0.14)",
    "--m-bad-bg": "rgba(138, 66, 0, 0.14)",
    "--m-good-border": "rgba(0, 90, 141, 0.45)",
    "--m-bad-border": "rgba(138, 66, 0, 0.45)",
    "--m-warn": "#92400E",
    "--m-mark-rgb": "0 114 178",
    "--m-ok-rgb": "0 114 178"
  },
  "contrast.default": {
    "--m-good": "#86EFAC",
    "--m-bad": "#FCA5A5",
    "--m-good-bg": "rgba(134, 239, 172, 0.14)",
    "--m-bad-bg": "rgba(252, 165, 165, 0.14)",
    "--m-good-border": "rgba(134, 239, 172, 0.45)",
    "--m-bad-border": "rgba(252, 165, 165, 0.45)",
    "--m-warn": "#FCD34D",
    "--m-mark-rgb": "248 113 113",
    "--m-ok-rgb": "74 222 128"
  },
  "contrast.safe": {
    "--m-good": "#7CC4F0",
    "--m-bad": "#FFB86B",
    "--m-good-bg": "rgba(124, 196, 240, 0.14)",
    "--m-bad-bg": "rgba(255, 184, 107, 0.14)",
    "--m-good-border": "rgba(124, 196, 240, 0.45)",
    "--m-bad-border": "rgba(255, 184, 107, 0.45)",
    "--m-warn": "#FCD34D",
    "--m-mark-rgb": "86 180 233",
    "--m-ok-rgb": "86 180 233"
  },
  "warm.default": {
    "--m-good": "#166534",
    "--m-bad": "#991B1B",
    "--m-good-bg": "rgba(22, 101, 52, 0.14)",
    "--m-bad-bg": "rgba(153, 27, 27, 0.14)",
    "--m-good-border": "rgba(22, 101, 52, 0.45)",
    "--m-bad-border": "rgba(153, 27, 27, 0.45)",
    "--m-warn": "#92400E",
    "--m-mark-rgb": "198 40 40",
    "--m-ok-rgb": "21 128 61"
  },
  "warm.safe": {
    "--m-good": "#005A8D",
    "--m-bad": "#8A4200",
    "--m-good-bg": "rgba(0, 90, 141, 0.14)",
    "--m-bad-bg": "rgba(138, 66, 0, 0.14)",
    "--m-good-border": "rgba(0, 90, 141, 0.45)",
    "--m-bad-border": "rgba(138, 66, 0, 0.45)",
    "--m-warn": "#92400E",
    "--m-mark-rgb": "0 114 178",
    "--m-ok-rgb": "0 114 178"
  }
};

const ACCENTS: Record<Accent, { light: Record<string, string>; dark: Record<string, string> }> = {
  "indigo": {
    "light": {
      "--m-primary-rgb": "59 91 219",
      "--m-primary-light-rgb": "76 110 245",
      "--m-accent-text": "#2F4AB8"
    },
    "dark": {
      "--m-primary-rgb": "69 96 216",
      "--m-primary-light-rgb": "122 146 240",
      "--m-accent-text": "#9DB4FF"
    }
  },
  "teal": {
    "light": {
      "--m-primary-rgb": "15 118 110",
      "--m-primary-light-rgb": "13 148 136",
      "--m-accent-text": "#115E59"
    },
    "dark": {
      "--m-primary-rgb": "15 118 110",
      "--m-primary-light-rgb": "45 212 191",
      "--m-accent-text": "#5EEAD4"
    }
  },
  "rose": {
    "light": {
      "--m-primary-rgb": "190 18 60",
      "--m-primary-light-rgb": "225 29 72",
      "--m-accent-text": "#9F1239"
    },
    "dark": {
      "--m-primary-rgb": "190 18 60",
      "--m-primary-light-rgb": "251 113 133",
      "--m-accent-text": "#FDA4AF"
    }
  },
  "violet": {
    "light": {
      "--m-primary-rgb": "109 40 217",
      "--m-primary-light-rgb": "124 58 237",
      "--m-accent-text": "#6D28D9"
    },
    "dark": {
      "--m-primary-rgb": "124 58 237",
      "--m-primary-light-rgb": "167 139 250",
      "--m-accent-text": "#C4B5FD"
    }
  },
  "amber": {
    "light": {
      "--m-primary-rgb": "180 83 9",
      "--m-primary-light-rgb": "217 119 6",
      "--m-accent-text": "#92400E"
    },
    "dark": {
      "--m-primary-rgb": "180 83 9",
      "--m-primary-light-rgb": "251 191 36",
      "--m-accent-text": "#FCD34D"
    }
  },
  "graphite": {
    "light": {
      "--m-primary-rgb": "51 65 85",
      "--m-primary-light-rgb": "71 85 105",
      "--m-accent-text": "#334155"
    },
    "dark": {
      "--m-primary-rgb": "71 85 105",
      "--m-primary-light-rgb": "148 163 184",
      "--m-accent-text": "#CBD5E1"
    }
  }
};

const CONTRAST_ACCENT: Record<string, string> = {
  "--m-primary-rgb": "0 51 204",
  "--m-primary-light-rgb": "77 124 255",
  "--m-accent-text": "#FFE14D"
};

/** Auto follows the device: high contrast if asked for, else dark or light. */
export function resolveTheme(choice: ThemeChoice, prefersDark: boolean, prefersMoreContrast: boolean): ResolvedTheme {
  if (choice !== "auto") return choice;
  if (prefersMoreContrast) return "contrast";
  return prefersDark ? "dark" : "light";
}

/** The complete set of CSS variables for one appearance. Applied inline on the app root. */
export function buildVars(a: Appearance, theme: ResolvedTheme): Record<string, string> {
  const dark = theme === "dark" || theme === "contrast";
  const accent = theme === "contrast" ? CONTRAST_ACCENT : ACCENTS[a.accent][dark ? "dark" : "light"];
  const semantic = SEMANTIC[`${theme}.${a.colourSafe ? "safe" : "default"}`];
  return { ...BASE[theme], ...accent, ...semantic };
}

export function systemPrefs(): { dark: boolean; moreContrast: boolean; reduceMotion: boolean } {
  if (typeof window === "undefined" || !window.matchMedia) return { dark: false, moreContrast: false, reduceMotion: false };
  return {
    dark: window.matchMedia("(prefers-color-scheme: dark)").matches,
    moreContrast: window.matchMedia("(prefers-contrast: more)").matches,
    reduceMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  };
}

const num = (v: unknown, d: number, lo: number, hi: number) =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;

/** Reads saved settings, ignoring anything invalid. `legacyTheme` is the old light/dark value from before this existed. */
export function loadAppearance(legacyTheme?: unknown): Appearance {
  const out: Appearance = { ...DEFAULT_APPEARANCE };
  try {
    const raw = typeof window !== "undefined" ? window.localStorage.getItem(APPEARANCE_KEY) : null;
    const s = raw ? (JSON.parse(raw) as Record<string, unknown>) : null;
    if (s) {
      if (["auto", "light", "dark", "contrast", "warm"].includes(String(s.theme))) out.theme = s.theme as ThemeChoice;
      if (String(s.accent) in ACCENTS) out.accent = s.accent as Accent;
      out.colourSafe = s.colourSafe === true;
      out.textSize = Math.round(num(s.textSize, 0, 0, 3)) as Appearance["textSize"];
      out.spacing = s.spacing === true;
      if (["default", "atkinson", "lexend"].includes(String(s.font))) out.font = s.font as FontChoice;
      if (["system", "reduce", "full"].includes(String(s.motion))) out.motion = s.motion as MotionChoice;
      out.extraTime = ([0, 25, 50] as const).includes(s.extraTime as 0 | 25 | 50) ? (s.extraTime as 0 | 25 | 50) : 0;
      out.speechRate = num(s.speechRate, 1, 0.7, 1.3);
      out.speechVoice = typeof s.speechVoice === "string" ? s.speechVoice : "";
      return out;
    }
  } catch {
    /* fall through to defaults */
  }
  // First run after this feature shipped: keep an existing light/dark choice, otherwise follow the device.
  if (legacyTheme === "light" || legacyTheme === "dark") out.theme = legacyTheme;
  return out;
}

export function saveAppearance(a: Appearance): void {
  try {
    window.localStorage.setItem(APPEARANCE_KEY, JSON.stringify(a));
  } catch {
    /* storage blocked or full: the settings still apply for this visit */
  }
}

/** Mirrors the settings onto <html> so plain CSS (and the games) can react to them. */
export function applyToDocument(a: Appearance, theme: ResolvedTheme, reduceMotion: boolean): void {
  const el = document.documentElement;
  el.dataset.theme = theme;
  el.dataset.cb = a.colourSafe ? "on" : "off";
  el.dataset.spacing = a.spacing ? "on" : "off";
  el.dataset.font = a.font;
  el.dataset.motion = reduceMotion ? "reduce" : "full";
  el.style.colorScheme = BASE[theme].colorScheme;
  el.style.backgroundColor = BASE[theme]["--m-canvas"];
  el.style.setProperty("--m-zoom", String(TEXT_ZOOM[a.textSize]));
}

/** Tiny blocking script for <head>: sets the theme colour before first paint so there is no flash. */
export const BOOT_SCRIPT = `(function(){try{var s=JSON.parse(localStorage.getItem(${JSON.stringify(APPEARANCE_KEY)})||"null")||{};var t=s.theme||"auto";var m=window.matchMedia;if(t==="auto"){t=m&&m("(prefers-contrast: more)").matches?"contrast":(m&&m("(prefers-color-scheme: dark)").matches?"dark":"light")}var C={dark:"#0B1226",light:"#F4F6FB",contrast:"#000000",warm:"#FBF4E6"};var e=document.documentElement;e.dataset.theme=t;e.style.backgroundColor=C[t]||C.light;e.style.colorScheme=(t==="dark"||t==="contrast")?"dark":"light";if(s.textSize)e.style.setProperty("--m-zoom",String([1,1.15,1.3,1.5][s.textSize]||1));if(s.font&&s.font!=="default")e.dataset.font=s.font}catch(_){}})();`;
