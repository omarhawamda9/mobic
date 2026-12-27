"use client";

import { useEffect, useRef, useState } from "react";
import { renderStudy, tracks } from "./studyAudio";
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
function Cover({ index }: { index: number }) {
  return <span className="study-cover" aria-hidden style={{ backgroundPosition: (index%3)*50+"% "+Math.floor(index/3)*50+"%" }} />;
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
            <span>{name}<small>{style}</small></span>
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
