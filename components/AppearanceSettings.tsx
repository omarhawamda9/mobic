"use client";

import { useEffect, useState, type ReactNode } from "react";
import {
  ACCENT_OPTIONS,
  DEFAULT_APPEARANCE,
  TEXT_SIZE_LABELS,
  THEME_OPTIONS,
  type Appearance,
  type FontChoice,
  type MotionChoice,
  type ResolvedTheme,
  type ThemeChoice,
} from "@/lib/appearance";
import { listVoices, speechSupported, useSpeech } from "@/lib/speech";

/** Settings sections for looks and accessibility. Every control applies immediately and is remembered on this device. */

const PREVIEW: Record<Exclude<ThemeChoice, "auto">, { bg: string; fg: string; accent: string }> = {
  light: { bg: "#F4F6FB", fg: "#111827", accent: "#3B5BDB" },
  dark: { bg: "#0B1226", fg: "#ECECEF", accent: "#7A92F0" },
  contrast: { bg: "#000000", fg: "#FFFFFF", accent: "#FFE14D" },
  warm: { bg: "#FBF4E6", fg: "#2B2118", accent: "#3B5BDB" },
};

const Check = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0">
    <path d="M4 13l5 5L20 6" />
  </svg>
);

const Heading = ({ children, id }: { children: ReactNode; id?: string }) => (
  <h3 id={id} className="mb-2 text-[13px] font-semibold text-[color:var(--m-muted)]">
    {children}
  </h3>
);

const Hint = ({ children }: { children: ReactNode }) => <p className="mt-1.5 text-xs leading-relaxed text-[color:var(--m-muted)]">{children}</p>;

function Segmented<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { id: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1 rounded-xl bg-[color:var(--m-box)] p-1">
      {options.map((o) => {
        const on = o.id === value;
        return (
          <button
            key={String(o.id)}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(o.id)}
            className={`flex min-h-9 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-[13px] font-medium transition ${
              on
                ? "border-[color:var(--m-field)] bg-[color:var(--m-canvas)] text-[color:var(--m-heading)] shadow-sm"
                : "border-transparent text-[color:var(--m-muted)] hover:text-[color:var(--m-text)]"
            }`}
          >
            {on && <Check />}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

function Switch({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <div className="text-sm font-medium text-[color:var(--m-text)]">{label}</div>
        {hint && <Hint>{hint}</Hint>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={`relative mt-0.5 h-7 w-12 shrink-0 cursor-pointer rounded-full border-2 transition ${
          checked ? "border-primary bg-primary" : "border-[color:var(--m-field)] bg-[color:var(--m-box)]"
        }`}
      >
        <span
          aria-hidden
          className={`absolute left-0.5 top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-white text-[10px] font-bold text-primary shadow transition-transform ${
            checked ? "translate-x-5" : "translate-x-0 text-[color:var(--m-faint)]"
          }`}
        >
          {checked ? "On" : ""}
        </span>
      </button>
    </div>
  );
}

const MOTION: { id: MotionChoice; label: string }[] = [
  { id: "system", label: "Match device" },
  { id: "reduce", label: "Reduce" },
  { id: "full", label: "Full" },
];
const FONTS: { id: FontChoice; label: string; family: string }[] = [
  { id: "default", label: "Standard", family: "var(--font-body)" },
  { id: "atkinson", label: "Atkinson Hyperlegible", family: "var(--font-atkinson), sans-serif" },
  { id: "lexend", label: "Lexend", family: "var(--font-lexend), sans-serif" },
];

export default function AppearanceSettings({
  appearance,
  resolved,
  onChange,
}: {
  appearance: Appearance;
  resolved: ResolvedTheme;
  onChange: (patch: Partial<Appearance>) => void;
}) {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  useEffect(() => {
    if (!speechSupported()) return;
    const load = () => setVoices(listVoices());
    load();
    window.speechSynthesis.addEventListener("voiceschanged", load);
    return () => window.speechSynthesis.removeEventListener("voiceschanged", load);
  }, []);
  const sample = useSpeech(appearance.speechRate, appearance.speechVoice);
  const isDefault = JSON.stringify(appearance) === JSON.stringify(DEFAULT_APPEARANCE);

  return (
    <>
      <section aria-labelledby="set-theme">
        <Heading id="set-theme">Theme</Heading>
        <div role="group" aria-label="Theme" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {THEME_OPTIONS.map((t) => {
            const on = appearance.theme === t.id;
            const p = t.id === "auto" ? null : PREVIEW[t.id];
            return (
              <button
                key={t.id}
                type="button"
                aria-pressed={on}
                onClick={() => onChange({ theme: t.id })}
                className={`flex cursor-pointer flex-col gap-2 rounded-xl border-2 p-2.5 text-left transition ${
                  on ? "border-primary bg-primary/10" : "border-[color:var(--m-field)] bg-[color:var(--m-surface)] hover:border-primary-light"
                }`}
              >
                <span
                  aria-hidden
                  className="relative flex h-10 items-end gap-1 overflow-hidden rounded-md border border-[color:var(--m-border-strong)] p-1.5"
                  style={p ? { background: p.bg } : { background: "#F4F6FB" }}
                >
                  {!p && <span className="absolute inset-y-0 right-0 w-1/2" style={{ background: "#0B1226" }} />}
                  <span className="h-1.5 w-6 rounded-sm" style={{ background: p ? p.fg : "#6B7280" }} />
                  <span className="h-3 w-3 rounded-sm" style={{ background: p ? p.accent : "#7A92F0" }} />
                </span>
                <span className="flex items-center gap-1.5 text-[13px] font-semibold text-[color:var(--m-heading)]">
                  {on && <Check />}
                  {t.label}
                </span>
                <span className="text-xs leading-snug text-[color:var(--m-muted)]">{t.hint}</span>
              </button>
            );
          })}
        </div>
        {appearance.theme === "auto" && <Hint>Following your device: using {resolved === "contrast" ? "high contrast" : resolved} right now.</Hint>}
      </section>

      <section aria-labelledby="set-colour">
        <Heading id="set-colour">Colour theme</Heading>
        <div role="group" aria-label="Colour theme" className="flex flex-wrap gap-2.5">
          {ACCENT_OPTIONS.map((a) => {
            const on = appearance.accent === a.id;
            return (
              <button
                key={a.id}
                type="button"
                aria-pressed={on}
                aria-label={a.label}
                title={a.label}
                onClick={() => onChange({ accent: a.id })}
                className={`flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border-2 text-white transition ${
                  on ? "border-[color:var(--m-heading)] ring-2 ring-[color:var(--m-canvas)]" : "border-transparent"
                }`}
                style={{ background: a.swatch }}
              >
                {on ? <Check /> : null}
              </button>
            );
          })}
        </div>
        <Hint>
          {resolved === "contrast"
            ? "High contrast uses its own fixed colours, so this choice applies in the other themes."
            : `Accent: ${ACCENT_OPTIONS.find((a) => a.id === appearance.accent)?.label}. It colours buttons, highlights and links.`}
        </Hint>
      </section>

      <section>
        <Switch
          label="Colour-blind-safe colours"
          hint="Swaps red and green cues (ticks, scores, correct and wrong) for blue and orange, and adds labels. Works with every theme."
          checked={appearance.colourSafe}
          onChange={(v) => onChange({ colourSafe: v })}
        />
      </section>

      <section aria-labelledby="set-size">
        <Heading id="set-size">Text size</Heading>
        <Segmented
          label="Text size"
          value={appearance.textSize}
          options={TEXT_SIZE_LABELS.map((l, i) => ({ id: i as 0 | 1 | 2 | 3, label: l }))}
          onChange={(v) => onChange({ textSize: v })}
        />
        <Hint>Makes everything bigger, including the games. On small screens the largest sizes are limited so nothing is cut off. Your browser's own zoom also works.</Hint>
      </section>

      <section aria-labelledby="set-font">
        <Heading id="set-font">Reading font</Heading>
        <div role="group" aria-label="Reading font" className="grid gap-2">
          {FONTS.map((f) => {
            const on = appearance.font === f.id;
            return (
              <button
                key={f.id}
                type="button"
                aria-pressed={on}
                onClick={() => onChange({ font: f.id })}
                className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border-2 px-3.5 py-2.5 text-left transition ${
                  on ? "border-primary bg-primary/10" : "border-[color:var(--m-field)] bg-[color:var(--m-surface)] hover:border-primary-light"
                }`}
              >
                <span className="min-w-0">
                  <span className="flex items-center gap-1.5 text-sm font-semibold text-[color:var(--m-heading)]">
                    {on && <Check />}
                    {f.label}
                  </span>
                  <span className="mt-0.5 block truncate text-[15px] text-[color:var(--m-text)]" style={{ fontFamily: f.family }}>
                    Il1 O0 The cell membrane is selectively permeable.
                  </span>
                </span>
              </button>
            );
          })}
        </div>
        <Hint>Atkinson Hyperlegible and Lexend are designed so letters are easy to tell apart. Try each and keep the one that feels easiest.</Hint>
      </section>

      <section>
        <Switch
          label="Roomier spacing"
          hint="More space between lines, letters and words. Helps if text feels crowded."
          checked={appearance.spacing}
          onChange={(v) => onChange({ spacing: v })}
        />
      </section>

      <section aria-labelledby="set-motion">
        <Heading id="set-motion">Animation</Heading>
        <Segmented label="Animation" value={appearance.motion} options={MOTION} onChange={(v) => onChange({ motion: v })} />
        <Hint>Reduce stops moving backgrounds, flips and transitions, including in the games. "Match device" follows your system setting.</Hint>
      </section>

      <section aria-labelledby="set-voice">
        <Heading id="set-voice">Read aloud</Heading>
        {speechSupported() ? (
          <div className="space-y-3">
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-[color:var(--m-text)]">Voice</span>
              <select
                value={appearance.speechVoice}
                onChange={(e) => onChange({ speechVoice: e.target.value })}
                className="w-full cursor-pointer rounded-xl border-2 border-[color:var(--m-field)] bg-[color:var(--m-surface)] px-3 py-2.5 text-sm text-[color:var(--m-text)]"
              >
                <option value="">Best available (British English)</option>
                {voices.map((v) => (
                  <option key={v.name} value={v.name}>
                    {v.name} ({v.lang})
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 flex items-center justify-between text-sm font-medium text-[color:var(--m-text)]">
                Speed <span className="tabular-nums text-[color:var(--m-muted)]">{appearance.speechRate.toFixed(1)}x</span>
              </span>
              <input
                type="range"
                min={0.7}
                max={1.3}
                step={0.1}
                value={appearance.speechRate}
                onChange={(e) => onChange({ speechRate: Number(e.target.value) })}
                className="h-6 w-full cursor-pointer accent-primary"
              />
            </label>
            <button
              type="button"
              onClick={() => (sample.state === "idle" ? sample.speak("This is how your reading voice sounds at this speed.") : sample.stop())}
              className="cursor-pointer rounded-xl border-2 border-[color:var(--m-field)] bg-[color:var(--m-surface)] px-4 py-2 text-sm font-semibold text-[color:var(--m-text)] transition hover:border-primary-light"
            >
              {sample.state === "idle" ? "Play a sample" : "Stop sample"}
            </button>
            <Hint>Use the Listen button on any tutor reply or mark scheme. The voice runs on your device; nothing is sent anywhere.</Hint>
          </div>
        ) : (
          <Hint>Your browser does not offer read-aloud voices. Try a recent version of Chrome, Edge, Safari or Firefox.</Hint>
        )}
      </section>

      <section aria-labelledby="set-time">
        <Heading id="set-time">Extra time on timed papers</Heading>
        <Segmented
          label="Extra time"
          value={appearance.extraTime}
          options={[
            { id: 0, label: "None" },
            { id: 25, label: "25% extra" },
            { id: 50, label: "50% extra" },
          ]}
          onChange={(v) => onChange({ extraTime: v })}
        />
        <Hint>Adds time to the paper timer, like exam access arrangements. Always follow the arrangements your school has agreed.</Hint>
      </section>

      <div>
        <button
          type="button"
          disabled={isDefault}
          onClick={() => onChange({ ...DEFAULT_APPEARANCE })}
          className="cursor-pointer rounded-xl border-2 border-[color:var(--m-field)] px-4 py-2 text-sm font-semibold text-[color:var(--m-text)] transition hover:border-primary-light disabled:cursor-not-allowed disabled:opacity-50"
        >
          Reset looks and accessibility
        </button>
      </div>
    </>
  );
}
