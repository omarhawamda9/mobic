"use client";
import { useRef, useState } from "react";
import Footer from "./Footer";

export default function More() {
  const [mobile, setMobile] = useState(false);
  const panel = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        className="inline-flex min-h-9 items-center gap-1 px-1 text-xs text-[color:var(--m-muted)] hover:underline"
        onClick={() => {
          setMobile(window.matchMedia("(max-width:700px)").matches);
          panel.current?.showModal();
        }}
      >
        <span className="hidden md:inline">More</span>
        <span className="md:hidden">Site links</span>
        <svg
          width="12"
          height="12"
          viewBox="0 0 12 12"
          fill="none"
          aria-hidden="true"
        >
          <path d="M2 8l4-4 4 4" stroke="currentColor" strokeWidth="1.4" />
        </svg>
      </button>
      <dialog
        className="directory"
        ref={panel}
        aria-label="Explore Mobic"
        onKeyDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          if (e.target === e.currentTarget) panel.current?.close();
        }}
      >
        <div>
          <div className="directory-head">
            <span>Explore Mobic</span>
            <button type="button" onClick={() => panel.current?.close()}>
              Close
            </button>
          </div>
          <Footer compact mobile={mobile} />
        </div>
      </dialog>
    </>
  );
}
