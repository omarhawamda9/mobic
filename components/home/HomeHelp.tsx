"use client";

import { useRef } from "react";
import VideoWalkthrough from "../VideoWalkthrough";
import PhoneGuide from "./PhoneGuide";

const sections = [
  ["Home", "Pick up your latest task or choose a subject. Use Add or change to update your courses."],
  ["Chat", "Ask about a topic or get feedback on an answer. Try a suggested question if you’re stuck."],
  ["Notes", "Choose a topic to read through the key ideas before you practise."],
  ["Flashcards", "Try to recall the answer before you turn the card over."],
  ["Practice", "Work through questions for your subject and check where you lost marks."],
  ["Papers", "Sit a timed paper and review your answers afterwards."],
  ["Games", "Test your recall in a short round or take a break with chess."],
  ["Required practicals", "Review the methods and equipment for each practical."],
  ["Progress", "Check your streak, review past results and see which topics need more work."],
  ["Settings", "Change your profile, adjust the display or replay the walkthrough under About."],
];

export default function HomeHelp() {
  const dialog = useRef<HTMLDialogElement>(null);
  const guide = useRef<HTMLDivElement>(null);

  return (
    <>
      <button
        type="button"
        aria-label="Help with Mobic"
        title="Help with Mobic"
        aria-haspopup="dialog"
        className="m-icon-button"
        onClick={() => {
          dialog.current?.showModal();
          guide.current?.scrollTo(0, 0);
        }}
      >
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
          <circle cx="12" cy="12" r="9" />
          <path d="M9.5 9a2.5 2.5 0 1 1 4 2c-1 .7-1.5 1-1.5 2.2M12 16.5h.01" />
        </svg>
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="help-title"
        onClick={(event) => { if (event.target === event.currentTarget) dialog.current?.close(); }}
        className="m-auto w-[min(32rem,92vw/var(--zoom,1))] overflow-hidden rounded-2xl bg-[color:var(--m-canvas)] p-0 text-[color:var(--m-text)] shadow-xl backdrop:bg-black/50"
      >
        <div className="flex max-h-[calc(85dvh/var(--zoom,1))] flex-col">
          <header className="flex shrink-0 items-center justify-between border-b border-[color:var(--m-divider)] px-5 py-2">
            <h2 id="help-title" className="text-lg font-semibold text-[color:var(--m-heading)]">Using Mobic</h2>
            <button type="button" className="m-icon-button text-xl" aria-label="Close help" onClick={() => dialog.current?.close()}>×</button>
          </header>
          <div ref={guide} className="min-h-0 overflow-y-auto overscroll-contain p-5">
            <VideoWalkthrough />
            <p className="mt-5 text-sm md:hidden">Tap More in the bottom bar to see all sections.</p>
            <dl className="mt-2 divide-y divide-[color:var(--m-divider)] text-sm leading-relaxed">
              {sections.map(([name, description]) => (
                <div key={name} className="py-3">
                  <dt className="font-semibold text-[color:var(--m-heading)]">{name}</dt>
                  <dd className="mt-0.5">{description}</dd>
                </div>
              ))}
            </dl>
            <PhoneGuide />
          </div>
        </div>
      </dialog>
    </>
  );
}
