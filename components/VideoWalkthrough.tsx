"use client";

import { useRef, useState } from "react";

export default function VideoWalkthrough() {
  const dialog = useRef<HTMLDialogElement>(null);
  const player = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);

  function watch() {
    const video = player.current!;
    setFailed(false);
    dialog.current!.showModal();
    // Keep playback in the click handler for mobile browsers. No MP4 request before this.
    video.src = "/walkthrough.mp4";
    void video.play().catch(() => {
      // Native controls remain available if the browser requires another tap.
      if (video.error && dialog.current?.open) setFailed(true);
    });
  }

  function stop() {
    const video = player.current!;
    video.pause();
    video.removeAttribute("src");
    video.load();
  }

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={watch}
        className="group flex w-full items-center gap-3 rounded-2xl border border-primary/60 bg-primary/10 p-3 text-left transition hover:bg-primary/20 sm:gap-4 sm:p-4"
      >
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-primary text-white transition group-hover:brightness-110">
          <svg aria-hidden="true" width={20} height={20} viewBox="0 0 24 24" fill="currentColor"><path d="M6 4.7a1.6 1.6 0 0 1 2.4-1.4l12 7.3a1.6 1.6 0 0 1 0 2.8l-12 7.3A1.6 1.6 0 0 1 6 19.3Z" /></svg>
        </span>
        <span>
          <span className="block text-base font-semibold leading-tight text-[color:var(--m-heading)]">Watch the video walkthrough</span>
          <span className="mt-1 block text-sm leading-snug text-[color:var(--m-text)]">See how to use Mobic and find your way around.</span>
        </span>
        <span className="relative ml-auto hidden shrink-0 sm:block">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/walkthrough.webp" alt="" width="112" height="63" className="rounded-lg" />
          <span className="absolute bottom-1 right-1 rounded bg-black/80 px-1 text-xs text-white">2:56</span>
        </span>
      </button>
      <dialog
        ref={dialog}
        aria-label="Mobic AI walkthrough"
        onClose={stop}
        onClick={(event) => { if (event.target === event.currentTarget) dialog.current?.close(); }}
        className="m-auto w-[min(64rem,94vw/var(--zoom,1))] max-w-none overflow-hidden rounded-2xl bg-[color:var(--m-canvas)] text-[color:var(--m-heading)] backdrop:bg-black/80"
      >
        <div className="flex items-center justify-between gap-2 px-4 py-1">
          <span className="font-semibold">Mobic AI</span>
          <button type="button" className="min-h-11 rounded-lg px-3 text-sm font-semibold hover:bg-[color:var(--m-track)]" onClick={() => dialog.current?.close()}>
            Close <span aria-hidden="true">✕</span>
          </button>
        </div>
        {failed && <p role="alert" className="p-4">Video unavailable. Check your connection or close the player to carry on.</p>}
        <video
          ref={player}
          controls
          playsInline
          preload="none"
          aria-label="Full Mobic AI walkthrough"
          onError={() => { if (dialog.current?.open) setFailed(true); }}
          className={failed ? "hidden" : "block aspect-video max-h-[calc(88dvh/var(--zoom,1)-3.5rem)] w-full bg-black object-contain"}
        >
          <track kind="captions" src="/walkthrough.vtt" srcLang="en" label="English" />
        </video>
      </dialog>
    </>
  );
}
