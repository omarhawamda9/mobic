"use client";

/**
 * Read-aloud helpers built on the browser's own speech engine (Web Speech API).
 * Nothing is sent anywhere: the voice runs on the student's device.
 */

import { useCallback, useEffect, useRef, useState } from "react";

export const speechSupported = (): boolean => typeof window !== "undefined" && "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;

const GREEK: Record<string, string> = {
  alpha: "alpha", beta: "beta", gamma: "gamma", delta: "delta", epsilon: "epsilon", theta: "theta", lambda: "lambda", mu: "mu",
  pi: "pi", rho: "rho", sigma: "sigma", tau: "tau", phi: "phi", omega: "omega", Delta: "delta", Omega: "omega", Sigma: "sigma", Phi: "phi",
};

/** Turns one piece of LaTeX into words a speech engine can read. Deliberately simple: covers what A-Level answers use. */
function latexToWords(src: string): string {
  let s = ` ${src} `;
  // shorthand like \frac12 means one half, not "twelve"
  s = s.replace(/\\[dt]?frac\s*1\s*2(?!\d)/g, " one half ").replace(/\\[dt]?frac\s*(\d)\s*(\d)(?!\d)/g, " $1 over $2 ");
  // limits on sums and integrals: "the sum from r equals 1 to n of"
  s = s
    .replace(/\\sum\s*_\s*\{([^{}]*)\}\s*\^\s*\{?([^{}\s]*)\}?/g, " the sum from $1 to $2 of ")
    .replace(/\\int\s*_\s*\{?([^{}\s^]*)\}?\s*\^\s*\{?([^{}\s]*)\}?/g, " the integral from $1 to $2 of ");
  // innermost-first loops so nested fractions and roots work
  for (let i = 0; i < 6; i++) {
    s = s.replace(/\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, " $1 over $2 ");
    s = s.replace(/\\sqrt\s*\[([^\]]*)\]\s*\{([^{}]*)\}/g, " root $1 of $2 ");
    s = s.replace(/\\sqrt\s*\{([^{}]*)\}/g, " square root of $1 ");
    s = s.replace(/\\(?:mathrm|mathbf|text|textbf|mathit|operatorname|boldsymbol|vec|overrightarrow)\s*\{([^{}]*)\}/g, " $1 ");
  }
  s = s
    .replace(/\^\s*\{?\s*2\s*\}?/g, " squared ")
    .replace(/\^\s*\{?\s*3\s*\}?/g, " cubed ")
    .replace(/\^\s*\{\s*-1\s*\}/g, " to the minus one ")
    .replace(/\^\s*\{([^{}]*)\}/g, " to the power $1 ")
    .replace(/\^\s*(\w)/g, " to the power $1 ")
    .replace(/_\s*\{([^{}]*)\}/g, " sub $1 ")
    .replace(/_\s*(\w)/g, " sub $1 ")
    .replace(/\\times/g, " times ")
    .replace(/\\div/g, " divided by ")
    .replace(/\\pm/g, " plus or minus ")
    .replace(/\\(?:leq?|leqslant)/g, " is less than or equal to ")
    .replace(/\\(?:geq?|geqslant)/g, " is greater than or equal to ")
    .replace(/\\neq?/g, " is not equal to ")
    .replace(/\\approx/g, " is approximately ")
    .replace(/\\(?:to|rightarrow|longrightarrow)/g, " tends to ")
    .replace(/\\infty/g, " infinity ")
    .replace(/\\int/g, " the integral of ")
    .replace(/\\sum/g, " the sum of ")
    .replace(/\\ln/g, " natural log of ")
    .replace(/\\(sin|cos|tan|sec|cosec|cot|log|sinh|cosh|tanh)/g, " $1 ")
    .replace(/\\pounds/g, " pounds ")
    .replace(/\\%/g, " percent ")
    .replace(/\\mathrm\{d\}/g, " d ")
    .replace(/\\(?:left|right|big|Big|,|;|:|!|quad|qquad)/g, " ")
    .replace(/\\\\/g, " ")
    .replace(/\\(alpha|beta|gamma|delta|epsilon|theta|lambda|mu|pi|rho|sigma|tau|phi|omega|Delta|Omega|Sigma|Phi)\b/g, (_m, g: string) => ` ${GREEK[g]} `)
    .replace(/\\cdot/g, " times ")
    .replace(/=/g, " equals ")
    .replace(/\+/g, " plus ")
    .replace(/(\w)\s*-\s*(\w)/g, "$1 minus $2")
    .replace(/\s-\s*(\d)/g, " minus $1")
    .replace(/\\[a-zA-Z]+/g, " ")
    .replace(/[{}\\$]/g, " ");
  return s.replace(/\s+/g, " ").trim();
}

/** Plain, speakable text from Markdown with LaTeX. */
export function toSpeakable(markdown: string): string {
  let t = markdown;
  t = t.replace(/```[\s\S]*?```/g, " code example omitted. ");
  t = t.replace(/\$\$([\s\S]+?)\$\$/g, (_m, a: string) => ` ${latexToWords(a)} `);
  t = t.replace(/\$([^$\n]+?)\$/g, (_m, a: string) => ` ${latexToWords(a)} `);
  t = t
    .replace(/\[(\d+)\s*marks?\]/gi, ". $1 marks. ")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^\s*[-*+]\s+/gm, "")
    .replace(/^\s*\d+[.)]\s+/gm, "")
    .replace(/\|/g, ", ")
    .replace(/^[\s:,-]{3,}$/gm, " ")
    .replace(/[*_`>~]/g, "")
    .replace(/\\n/g, " ");
  return t.replace(/\s+/g, " ").trim();
}

/** Splits into sentence-sized chunks: some browsers cut off a single long utterance after about 15 seconds. */
export function chunkText(text: string, max = 220): string[] {
  const parts = text.match(/[^.!?;:]+[.!?;:]*\s*/g) ?? [text];
  const out: string[] = [];
  let cur = "";
  for (const p of parts) {
    if ((cur + p).length > max && cur) {
      out.push(cur.trim());
      cur = p;
    } else cur += p;
  }
  if (cur.trim()) out.push(cur.trim());
  // very long unbroken pieces
  return out.flatMap((c) => (c.length > max * 1.6 ? c.match(new RegExp(`.{1,${max}}(\\s|$)`, "g")) ?? [c] : [c]));
}

export function listVoices(): SpeechSynthesisVoice[] {
  if (!speechSupported()) return [];
  const all = window.speechSynthesis.getVoices();
  const english = all.filter((v) => /^en([-_]|$)/i.test(v.lang));
  return (english.length ? english : all).slice().sort((a, b) => {
    const rank = (v: SpeechSynthesisVoice) => (/en[-_]GB/i.test(v.lang) ? 0 : /^en/i.test(v.lang) ? 1 : 2);
    return rank(a) - rank(b) || a.name.localeCompare(b.name);
  });
}

export function pickVoice(name: string): SpeechSynthesisVoice | undefined {
  const voices = listVoices();
  return (name ? voices.find((v) => v.name === name) : undefined) ?? voices.find((v) => /en[-_]GB/i.test(v.lang)) ?? voices[0];
}

export type SpeechState = "idle" | "playing" | "paused";

/** One voice at a time across the whole app: starting a new reading stops the previous one. */
let activeToken = 0;
let activeStop: (() => void) | null = null;

export function useSpeech(rate: number, voiceName: string) {
  const [state, setState] = useState<SpeechState>("idle");
  const myToken = useRef(0);

  const stop = useCallback(() => {
    if (!speechSupported()) return;
    if (myToken.current === activeToken) activeToken++;
    window.speechSynthesis.cancel();
    setState("idle");
  }, []);

  const speak = useCallback(
    (text: string) => {
      if (!speechSupported() || !text.trim()) return;
      activeStop?.();
      const synth = window.speechSynthesis;
      synth.cancel();
      const chunks = chunkText(text);
      const token = ++activeToken;
      myToken.current = token;
      activeStop = () => setState("idle");
      setState("playing");
      const voice = pickVoice(voiceName);
      const next = (i: number) => {
        if (token !== activeToken) return;
        if (i >= chunks.length) {
          setState("idle");
          return;
        }
        const u = new SpeechSynthesisUtterance(chunks[i]);
        u.rate = rate;
        u.lang = voice?.lang ?? "en-GB";
        if (voice) u.voice = voice;
        u.onend = () => next(i + 1);
        u.onerror = (e) => {
          if (e.error === "canceled" || e.error === "interrupted") return;
          setState("idle");
        };
        synth.speak(u);
      };
      next(0);
    },
    [rate, voiceName],
  );

  const pause = useCallback(() => {
    if (!speechSupported()) return;
    window.speechSynthesis.pause();
    setState("paused");
  }, []);
  const resume = useCallback(() => {
    if (!speechSupported()) return;
    window.speechSynthesis.resume();
    setState("playing");
  }, []);

  // never keep talking after the student leaves the screen
  useEffect(() => () => {
    if (myToken.current === activeToken && speechSupported()) {
      activeToken++;
      window.speechSynthesis.cancel();
    }
  }, []);

  return { state, speak, pause, resume, stop, supported: speechSupported() };
}
