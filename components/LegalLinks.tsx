"use client";

import { useId, useRef } from "react";

import { notices } from "@/lib/notices";

function Notice({ notice }: { notice: typeof notices[number] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  return (
    <>
      <button type="button" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}
        className="min-h-8 text-xs text-[color:var(--m-muted)] underline-offset-4 hover:underline focus-visible:underline">
        {notice.label}
      </button>
      <dialog ref={dialog} aria-labelledby={id} onKeyDown={e => e.stopPropagation()}
        onClick={e => { if (e.target === e.currentTarget) dialog.current?.close(); }}
        className="m-auto w-[min(36rem,92vw)] overflow-hidden rounded-2xl border border-[color:var(--m-border)] bg-[color:var(--m-sidebar)] p-0 text-left text-[color:var(--m-text)] m-dialog-shadow backdrop:bg-black/60">
        <div className="flex max-h-[80dvh] flex-col">
          <div className="flex items-center justify-between gap-3 border-b border-[color:var(--m-divider)] px-5 py-3">
            <h2 id={id} className="text-lg font-bold">{notice.title}</h2>
            <button type="button" onClick={() => dialog.current?.close()} className="min-h-10 px-2 text-sm font-semibold text-[color:var(--m-accent-text)]">Close</button>
          </div>
          <div tabIndex={0} className="space-y-5 overflow-y-auto overscroll-contain p-5 text-sm leading-relaxed">
            {notice.sections.map(([heading, body]) => (
              <section key={heading}>
                <h3 className="mb-1 font-bold">{heading}</h3>
                <p>{body}</p>
              </section>
            ))}
            <p>Contact <a className="break-all underline" href="mailto:omarhawamda009@gmail.com">omarhawamda009@gmail.com</a></p>
          </div>
        </div>
      </dialog>
    </>
  );
}

export default function LegalLinks() {
  return (
    <div className="flex flex-wrap items-center gap-x-3">
      {notices.map(notice => <Notice key={notice.label} notice={notice} />)}
    </div>
  );
}
