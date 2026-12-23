"use client";
import { readRound, saveRound } from "@/lib/roundStorage";

import { useEffect, useRef, useState } from "react";
import type { MarkResponse, MarkResult, Subject } from "@/types/mobic";
import { compressImage, MAX_IMAGES } from "@/lib/photos";
import { needsSupport, supportMessage } from "@/lib/studentSupport";
import Md from "./games/Md";

export default function PaperAnswer({ sheet, id, number, subject, topic, onMark, buttonClassName, children }: {
  buttonClassName: string; children: React.ReactNode;
  sheet: string; id: string; number: number; subject: Subject; topic: string; onMark: (value: string) => void;
}) {
  const key = "answer." + sheet + "." + id;
  const [local] = useState(() => readRound<{open:boolean; text:string; result?:MarkResult}>(key));
  const [open, setOpen] = useState(local?.open ?? false);
  const [text, setText] = useState(local?.text ?? "");
  const [photos, setPhotos] = useState<string[]>([]);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState<MarkResult>(local?.result);
  useEffect(() => {
    if (open || local || text || result) saveRound(key, {open,text: needsSupport(text) ? "" : text,result});
  }, [open,local,text,result,key]);
  const request = useRef<AbortController | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  useEffect(() => () => request.current?.abort(), []);

  async function add(files: File[]) {
    if (status || !files.length) return;
    setStatus("Compressing photos…");
    setError("");
    const ready = [...photos];
    for (const file of files) {
      if (ready.length >= MAX_IMAGES) { setError("Four photos attached. Remove one to add another."); break; }
      try { ready.push(await compressImage(file)); }
      catch { setError("Couldn’t read a photo. Try a JPEG or PNG."); }
    }
    setPhotos(ready);
    setStatus("");
  }

  async function mark() {
    if (status || (!text.trim() && !photos.length)) return;
    if (needsSupport(text)) { setError(supportMessage); return; }
    const controller = new AbortController();
    request.current = controller;
    setStatus("Marking your work…");
    setError("");
    try {
      const res = await fetch("/api/mark", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionId: id, subject, answer: text, photos }), signal: controller.signal });
      const data: MarkResponse = await res.json();
      if (controller.signal.aborted) return;
      if (data.ok === false) {
        setError(data.error.code === "SERVER_ERROR" ? "AI marking is unavailable. Try again or use the mark scheme below." : data.error.message);
        return;
      }
      setResult(data);
      setPhotos([]);
      onMark(String(data.score));
    } catch {
      if (!controller.signal.aborted) setError("Couldn’t reach the marker. Your work is still here. Try again.");
    } finally { setStatus(""); }
  }

  const action = "min-h-11 rounded-lg px-3 font-semibold focus-visible:outline-2 disabled:opacity-50";
  return (
    <section className="mt-3 text-sm text-slate-900 print:hidden sm:ml-6">
      <div className="grid grid-cols-3 gap-1.5 sm:flex sm:flex-wrap sm:items-center sm:gap-2">
        <button aria-expanded={open} onClick={() => setOpen(!open)} className={buttonClassName}>
          {open ? "Hide my work" : result ? "Review feedback" : "Answer & get feedback"}
        </button>
        {children}
      </div>
      {open && <div className="mt-2 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3"
        onPaste={e => { if (!result && e.clipboardData.files.length) { e.preventDefault(); void add(Array.from(e.clipboardData.files)); } }}
        onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); if (!result) void add(Array.from(e.dataTransfer.files)); }}>
        <p className="font-semibold">Question {number} · {topic}</p>
        {(!result || text) && <textarea aria-label={`Answer to question ${number}`} rows={5} maxLength={4000}
          className="w-full rounded-lg border border-slate-300 bg-white p-3 text-base outline-indigo-500"
          placeholder="Write your answer or attach photos of your working. Label each part."
          readOnly={!!result || !!status} value={text} onChange={e => setText(e.target.value)} />}
        {result ? <div role="status" className="space-y-2">
          <p className="text-base font-bold text-indigo-800">{result.score} / {result.max} · AI estimate</p>
          <Md>{result.feedback}</Md>
          <p className="font-semibold">How to improve</p><Md>{result.improve}</Md>
          {result.points.some(p => p.comment) && <details>
            <summary className="cursor-pointer py-2 font-semibold">Examiner comments</summary>
            {result.points.filter(p => p.comment).map(p => <Md key={p.index}>{(p.awarded ? "✓ " : "• ") + p.comment}</Md>)}
          </details>}
          <button className={action + " bg-white ring-1 ring-slate-300"} onClick={() => {setResult(undefined); onMark("");}}>Try again</button>
        </div> : <>
          <div className="flex flex-wrap gap-2">
            {photos.map((photo,i) => <figure key={i}>
              {/* Local, short-lived JPEG preview */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photo} alt={`Working ${i+1}`} className="h-24 w-24 rounded-lg bg-white object-contain" />
              <button disabled={!!status} className={action} onClick={() => setPhotos(photos.filter((_,k) => k !== i))}>Remove {i+1}</button>
            </figure>)}
          </div>
          <p className="text-xs leading-relaxed text-slate-600">Google Gemini receives your answer and up to four compressed photos when you request marking. Cover personal details. Photos are removed after marking.</p>
          <div className="flex flex-wrap items-center gap-2">
            <input type="file" accept="image/*" multiple hidden ref={picker} onChange={e => {
              void add(Array.from(e.target.files ?? [])); e.target.value = "";
            }}/>
            <button className={action + " bg-white ring-1 ring-slate-300"} disabled={!!status || photos.length >= MAX_IMAGES} onClick={() => picker.current?.click()}>Add photos</button>
            <span className="text-xs text-slate-600">{text.length} / 4000</span>
            <button className={action + " ml-auto bg-indigo-700 text-white"} disabled={!!status || (!photos.length && !text.trim())} onClick={mark}>Mark my answer</button>
          </div>
          <p role="status">{status}</p>
          {error && <p role="alert" className="text-red-800">{error}</p>}
        </>}
      </div>}
    </section>
  );
}
