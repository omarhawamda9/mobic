"use client";

import { useEffect, useRef, useState } from "react";
import { isStandalone } from "../InstallApp";

function Icon({ path }: { path: string }) {
  return (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d={path} />
    </svg>
  );
}

export default function PhoneGuide() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [android, setAndroid] = useState(false);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    setAndroid(/Android/i.test(navigator.userAgent));
    setInstalled(isStandalone());
    const hide = () => setInstalled(true);
    window.addEventListener("appinstalled", hide);
    return () => window.removeEventListener("appinstalled", hide);
  }, []);

  if (installed) return null;

  const steps = [
    {
      instruction: <>Open <strong>www.mobicai.com</strong> in {android ? "Chrome" : "Safari"}. Tap the three dots {android ? "at the top right." : "beside the address bar. If you see the Share button, tap it instead."}</>,
      preview: <>
        <span className="flex-1 rounded-full bg-slate-100 px-2 py-1.5 text-center">www.mobicai.com</span>
        <span className="grid size-8 place-items-center rounded-full bg-blue-50 text-xl font-bold text-blue-700 ring-2 ring-blue-600">{android ? "⋮" : "⋯"}</span>
      </>,
    },
    ...(!android ? [{
      instruction: <>Choose <strong>Share</strong> to open the share sheet.</>,
      preview: <>Share <Icon path="M12 15V2m-4 4 4-4 4 4M7 10H4v12h16V10h-3" /></>,
    }] : []),
    {
      instruction: android
        ? <>Tap <strong>Add to Home screen</strong>. If Chrome shows <strong>Install app</strong> instead, choose that.</>
        : <>Scroll down and tap <strong>Add to Home Screen</strong>. If it’s missing, check <strong>Edit Actions</strong>.</>,
      preview: <>Add to Home {android ? "screen" : "Screen"} <Icon path="M3 3h18v18H3zM12 7v10M7 12h10" /></>,
    },
    {
      instruction: android
        ? <>Choose <strong>Install</strong> and confirm. If only <strong>Create shortcut</strong> is available, select it and tap <strong>Add</strong>.</>
        : <>Turn on <strong>Open as Web App</strong> if shown, then tap <strong>Add</strong>.</>,
      preview: <>
        <span className="flex items-center gap-2"><img src="/icons/icon-192.png" width="28" height="28" className="rounded-lg" alt="" /> Mobic AI</span>
        <span className="rounded-full bg-blue-700 px-4 py-1.5 text-white">{android ? "Install" : "Add"}</span>
      </>,
    },
  ];

  return (
    <>
      <button type="button" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}
        className="ml-auto inline-flex min-h-11 items-center gap-1 text-xs font-normal text-[color:var(--m-muted)] underline-offset-4 hover:text-[color:var(--m-heading)] hover:underline focus-visible:underline">
        Add Mobic to your phone
        <span aria-hidden="true">+</span>
      </button>
      <dialog ref={dialog} aria-labelledby="phone-title"
        className="m-auto max-h-[88dvh] w-[min(27rem,92vw)] overflow-y-auto overscroll-contain rounded-3xl bg-[color:var(--m-surface)] p-5 text-sm text-[color:var(--m-text)] shadow-2xl backdrop:bg-black/50">
        <div className="flex items-center justify-between gap-2">
          <h2 id="phone-title" className="text-lg font-semibold">Add Mobic AI to your phone</h2>
          <button type="button" aria-label="Close guide" onClick={() => dialog.current?.close()} className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-[color:var(--m-box)]">
            <Icon path="M6 6l12 12M18 6 6 18" />
          </button>
        </div>
        <p className="text-[color:var(--m-muted)]">Launch Mobic AI from your home screen with one tap.</p>
        <div role="group" aria-label="Phone type" className="my-4 flex rounded-xl bg-[color:var(--m-box)] p-1">
          {["iPhone (iOS)", "Android"].map((label, i) => (
            <button key={label} type="button" aria-pressed={android === (i === 1)} onClick={() => setAndroid(i === 1)}
              className="min-h-11 flex-1 rounded-lg font-semibold aria-pressed:bg-[color:var(--m-surface)] aria-pressed:text-[color:var(--m-accent-text)] aria-pressed:shadow-sm">
              {label}
            </button>
          ))}
        </div>
        <ol className="space-y-4">
          {steps.map(({ instruction, preview }, i) => (
            <li key={i} className="flex gap-3">
              <span aria-hidden="true" className="grid size-6 shrink-0 place-items-center rounded-full bg-[color:var(--m-box)] text-xs font-bold">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <p className="leading-relaxed">{instruction}</p>
                <div aria-hidden="true" className="mt-2 flex min-h-12 items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-[13px] font-medium text-slate-900 shadow-sm">
                  {preview}
                </div>
              </div>
            </li>
          ))}
        </ol>
      </dialog>
    </>
  );
}
