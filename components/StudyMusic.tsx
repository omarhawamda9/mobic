"use client";

import { useEffect, useRef, useState } from "react";
import { durationLabel, renderStudy, tracks } from "./studyAudio";
import "./studyMusic.css";

const icons = {
  play: "M7 4L20 12 7 20Z",
  pause: "M7 5V19M17 5V19",
  next: "M5 5L16 12 5 19ZM19 5V19",
  close: "M6 6L18 18M18 6L6 18",
};
function Icon({ name }: { name: keyof typeof icons }) {
  return <svg aria-hidden width="17" height="17" viewBox="0 0 24 24">
    <path d={icons[name]} stroke="currentColor" strokeWidth={name === "pause" ? 3 : 2}
      strokeLinecap="round" strokeLinejoin="round" fill={name === "next" || name === "play" ? "currentColor" : "none"} />
  </svg>;
}
// Small two-colour glyphs shared by the bank and floating player.
const covers = [
  ["#272556", "#ffdb89", <path d="M24 7a13 13 0 1 0 10 20A14 14 0 0 1 24 7ZM30 8l1.5 4.5L36 14l-4.5 1.5L30 20l-1.5-4.5L24 14l4.5-1.5Z"/>],
  ["#c5ebd8", "#125649", <path d="M17 5 8 19h4L5 29h10v6h4v-6h9l-7-10h4Zm10 8-3 5 7 10h-4l3 4h7l-6-10h3Z"/>],
  ["#fbe2bc", "#994125", <path d="M6 10q7-2 13 2v20q-6-4-13-2Zm28 0q-7-2-13 2v20q6-4 13-2Z"/>],
  ["#cce6ff", "#2359ab", <path d="M12 7 8 16m15-9-4 9m15-9-4 9M12 23l-4 9m15-9-4 9m15-9-4 9" stroke="currentColor" strokeWidth="4" strokeLinecap="round"/>],
  ["#462451", "#ffb6d4", <path fillRule="evenodd" d="M20 5a15 15 0 1 0 0 30 15 15 0 1 0 0-30Zm0 9a6 6 0 1 0 0 12 6 6 0 1 0 0-12Zm0 4a2 2 0 1 0 0 4 2 2 0 1 0 0-4Z"/>],
  ["#ffca91", "#963e20", <path d="M4 22Q14 5 24 13L36 23Q22 16 4 27Zm0 8Q20 20 36 26v5H4Z"/>],
  ["#70282f", "#ffac60", <path d="M19 4c3 11-11 13-10 22q1 7 9 9-5-6 3-13 6 7 2 13 14-5 6-23l-3 6Q26 9 19 4Z"/>],
  ["#ddd6ff", "#543695", <path d="M13 11 31 7v20a5 5 0 1 1-3-4.6V14l-12 2.7V30a5 5 0 1 1-3-4.6Z"/>],
  ["#125166", "#ffe69d", <><path d="M9 21a11 11 0 0 1 22 0Z"/><path d="M6 26h28M12 31h16" stroke="currentColor" strokeWidth="3" strokeLinecap="round"/></>],
] as const;

function Cover({ index }: { index: number }) {
  const [background, color, glyph] = covers[index];
  return <span className="study-cover" aria-hidden style={{ background, color }}>
    <svg width="38" height="38" viewBox="0 0 40 40" fill="currentColor">{glyph}</svg>
  </span>;
}

type Session = { ctx: AudioContext; gain: GainNode; source: AudioBufferSourceNode; start: number };

export default function StudyMusic() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const bank = useRef<HTMLDialogElement>(null);
  const player = useRef<HTMLDivElement>(null);
  const progress = useRef<HTMLSpanElement>(null);
  const audio = useRef<Session | null>(null);
  const drag = useRef<{ x: number; y: number; id: number } | null>(null);
  const [selected, select] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [volume, setVolume] = useState(.32);
  const [error, setError] = useState(false);

  function dispose() {
    const old = audio.current;
    audio.current = null;
    if (old) {
      old.source.stop();
      void old.ctx.close();
    }
  }
  useEffect(() => dispose, []);

  function stop() {
    dispose();
    select(null);
    setPlaying(false);
    setError(false);
    drag.current = null;
  }
  function fail() {
    stop();
    setError(true);
    if (!bank.current?.open) bank.current?.showModal();
  }
  async function play(index: number) {
    let ctx: AudioContext | undefined;
    try {
      const previous = audio.current;
      ctx = previous?.ctx ?? new AudioContext();
      const ready = ctx.resume();
      const source = ctx.createBufferSource();
      source.buffer = renderStudy(ctx,index);
      source.loop = true;
      const gain = ctx.createGain();
      source.connect(gain).connect(ctx.destination);
      const start = ctx.currentTime;
      gain.gain.setValueAtTime(0,start);
      gain.gain.linearRampToValueAtTime(volume,start+.25);
      if (previous) {
        previous.gain.gain.setTargetAtTime(0,start,.04);
        previous.source.stop(start+.22);
      }
      source.start(start);
      const session = { ctx, source, gain, start };
      audio.current = session;
      setError(false);
      select(index);
      setPlaying(true);
      bank.current?.close();
      await ready;
      if (audio.current === session && ctx.state !== "running") setPlaying(false);
    } catch {
      if (!audio.current && ctx && ctx.state !== "closed") void ctx.close();
      if (audio.current?.ctx === ctx || !ctx || !audio.current) fail();
    }
  }
  async function toggle() {
    const current = audio.current;
    if (!current) return;
    try {
      if (current.ctx.state === "running") await current.ctx.suspend();
      else await current.ctx.resume();
      if (audio.current === current) setPlaying(current.ctx.state === "running");
    } catch {
      if (audio.current === current) fail();
    }
  }
  useEffect(() => {
    if (!playing) return;
    const update = () => {
      const s = audio.current;
      if (s && progress.current && s.source.buffer) {
        const fraction = ((s.ctx.currentTime-s.start)/s.source.buffer.duration)%1;
        progress.current.style.transform = "scaleX("+fraction+")";
      }
    };
    update();
    const timer = window.setInterval(update,500);
    return () => window.clearInterval(timer);
  },[selected,playing]);

  function move(x: number,y: number) {
    const el = player.current;
    if (!el) return;
    const v = window.visualViewport;
    const left = (v?.offsetLeft ?? 0)+8, top = (v?.offsetTop ?? 0)+8;
    el.style.left = Math.max(left,Math.min(x,left+(v?.width ?? innerWidth)-el.offsetWidth-16))+"px";
    el.style.top = Math.max(top,Math.min(y,top+(v?.height ?? innerHeight)-el.offsetHeight-16))+"px";
    el.style.bottom = el.style.right = "auto";
  }
  useEffect(() => {
    function fit() {
      const rect = player.current?.getBoundingClientRect();
      if (rect) move(rect.left,rect.top);
    }
    window.addEventListener("resize",fit);
    window.visualViewport?.addEventListener("resize",fit);
    return () => {
      window.removeEventListener("resize",fit);
      window.visualViewport?.removeEventListener("resize",fit);
    };
  },[]);

  if (!mounted) return null;
  return <>
    <dialog data-nosnippet="" ref={bank} id="study-bank" className="study-ui" aria-labelledby="study-title"
      onKeyDown={e => e.stopPropagation()} onClick={e => { if (e.target === e.currentTarget) bank.current?.close(); }}>
      <div className="study-inner">
        <div className="study-row">
          <h2 id="study-title">Study Music</h2>
          <button aria-label="Close music bank" onClick={()=>bank.current?.close()}><Icon name="close" /></button>
        </div>
        {error && <p role="alert">Audio couldn’t start. Try playing a track again.</p>}
        <label className="study-row">Volume
          <input type="range" min="0" max="1" step=".01" value={volume} onChange={e=>{
            const value = Number(e.target.value);
            setVolume(value);
            const s = audio.current;
            if (s) s.gain.gain.setTargetAtTime(value,s.ctx.currentTime,.025);
          }} />
        </label>
        {tracks.map(([name,style],index) => {
          const active = index === selected;
          return <button key={name} className="study-row" aria-current={active || undefined}
            aria-label={(active && playing ? "Pause " : "Play ")+name}
            onClick={()=>{ if (active) { void toggle(); bank.current?.close(); } else void play(index); }}>
            <Cover index={index} />
            <span>{name}<small>{style} · {durationLabel(index)}</small></span>
            <Icon name={active && playing ? "pause" : "play"} />
          </button>;
        })}
      </div>
    </dialog>
    {selected !== null && <div ref={player} className="study-ui study-mini" role="group" aria-label="Study Music player">
      <button aria-label="Open music bank" title="Music and volume" onClick={()=>bank.current?.showModal()}><Cover index={selected} /></button>
      <div className="study-grip" title="Drag to move"
        onPointerDown={e=>{
          if (!e.isPrimary || e.button !== 0) return;
          const rect = player.current!.getBoundingClientRect();
          drag.current = {x:e.clientX-rect.left,y:e.clientY-rect.top,id:e.pointerId};
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={e=>{
          const d = drag.current;
          if (d?.id === e.pointerId) move(e.clientX-d.x,e.clientY-d.y);
        }}
        onLostPointerCapture={()=>{ drag.current = null; }}>
        {tracks[selected][0]}<small>Mobic</small>
      </div>
      <button aria-label={playing ? "Pause" : "Resume"} onClick={toggle}><Icon name={playing ? "pause" : "play"} /></button>
      <button aria-label="Next track" onClick={()=>play((selected+1)%tracks.length)}><Icon name="next" /></button>
      <button aria-label="Stop and close music" onClick={stop}><Icon name="close" /></button>
      <span className="study-line" ref={progress} />
    </div>}
  </>;
}
