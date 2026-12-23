"use client";

import { useAppearance } from "@/lib/appearanceContext";
import { toSpeakable, useSpeech } from "@/lib/speech";

const Icon = ({ d }: { d: string }) => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0">
    <path d={d} />
  </svg>
);
const SPEAKER = "M11 5 6 9H3v6h3l5 4V5zM15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13";
const MIC = "M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0V5zM5 11v1a7 7 0 0 0 14 0v-1M12 19v3";
const PAUSE = "M8 5v14M16 5v14";
const STOP = "M6 6h12v12H6z";
const PLAY = "M7 4l13 8-13 8V4z";

/**
 * Reads text aloud with the browser's own voice. Renders nothing where speech is not available.
 * `getText` is called when the student presses play, so it always reads the current content.
 */
export default function ListenButton({
  getText,
  label = "Listen",
  compact = false,
  microphone = false,
  className = "",
  subject,
}: {
  getText: () => string;
  label?: string;
  compact?: boolean;
  microphone?: boolean;
  className?: string;
  /** What is being read, for the accessible name, e.g. "question 3". */
  subject?: string;
}) {
  const a = useAppearance();
  const { state, speak, pause, resume, stop, supported } = useSpeech(a.speechRate, a.speechVoice);
  if (!supported) return null;
  const what = subject ? ` ${subject}` : "";
  const base =
    className ||
    "inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[color:var(--m-field)] bg-[color:var(--m-surface)] px-3 py-1 text-[13px] font-medium text-[color:var(--m-text)] transition hover:border-primary-light";

  if (microphone) {
    const idle = state === "idle";
    const title = idle ? `Listen to${what} aloud` : `Stop reading${what}`;
    return (
      <button type="button" className={base} title={title} aria-label={title}
        onClick={idle ? () => speak(toSpeakable(getText())) : stop}>
        <Icon d={idle ? MIC : STOP} />
      </button>
    );
  }

  if (state === "idle") {
    return (
      <button type="button" className={base} title={label} aria-label={`${label}${what} aloud`} onClick={() => speak(toSpeakable(getText()))}>
        <Icon d={SPEAKER} />
        {!compact && label}
      </button>
    );
  }
  return (
    <span role="group" aria-label={`Reading${what} aloud`} className="inline-flex items-center gap-1.5 print:hidden">
      {state === "playing" ? (
        <button type="button" className={base} title="Pause" aria-label={`Pause reading${what}`} onClick={pause}>
          <Icon d={PAUSE} />
          {!compact && "Pause"}
        </button>
      ) : (
        <button type="button" className={base} title="Resume" aria-label={`Resume reading${what}`} onClick={resume}>
          <Icon d={PLAY} />
          {!compact && "Resume"}
        </button>
      )}
      <button type="button" className={base} title="Stop" aria-label={`Stop reading${what}`} onClick={stop}>
        <Icon d={STOP} />
        {!compact && "Stop"}
      </button>
    </span>
  );
}
