"use client";

import { Rank, Trophy } from "./Awards";
import { usePathname, useSearchParams } from "next/navigation";
import { navigate, updateQuery } from "@/lib/routes";
import { subjectFromScene } from "@/lib/subjects";
import { useEffect, useState } from "react";
import { validName, type Attempt, type Mode, type SceneKey } from "@/lib/blitz";

type Player = { name: string; key: string };
type Row = { name: string; place: number; score: number | null; streak: number; mine: number };
const STORAGE = "mobic.blitz.player";

const LOCAL = "mobic.blitz.device";
type LocalScore = { name: string; score: number; streak: number } & { scene: SceneKey; mode: Mode };

function localScores(): LocalScore[] {
  try {
    const scores = JSON.parse(localStorage.getItem(LOCAL) || "[]");
    return Array.isArray(scores) ? scores.filter(s => typeof s?.name === "string" && Number.isFinite(s.score)) : [];
  } catch { return []; }
}

function localName() {
  try { return localStorage.getItem("mobic_student_name")?.trim() || "Guest"; }
  catch { return "Guest"; }
}

function localBoard(scene: SceneKey, mode: Mode): Row[] {
  const current = localName();
  return localScores().filter(s => s.scene === scene && s.mode === mode)
    .sort((a,b) => b.score - a.score || b.streak - a.streak)
    .map((s,i) => ({ ...s, place: i+1, mine: Number(s.name === current) }))
    .filter(row => row.place <= 10 || row.mine);
}

export function clearLocalBoard() {
  try { localStorage.removeItem(LOCAL); } catch {}
}

function saveLocalBest(scene: SceneKey, mode: Mode, score: number, streak: number) {
  const name = localName();
  const scores = localScores();
  const existing = scores.find(s => s.name === name && s.mode === mode && s.scene === scene);
  if (existing && existing.score >= score) return;
  const updated = scores.filter(s => s !== existing);
  updated.push({ name, scene, mode, score, streak });
  try { localStorage.setItem(LOCAL, JSON.stringify(updated)); } catch {}
}

function readPlayer(): Player | null {
  try {
    const p = JSON.parse(localStorage.getItem(STORAGE) || "null");
    return validName(p?.name) && typeof p?.key === "string" ? p : null;
  } catch { return null; }
}

async function boardRequest(body: object): Promise<Row[]> {
  const data = JSON.stringify(body);
  const response = await fetch("/api/blitz", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: data, keepalive: data.length < 16000, signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error("Board unavailable");
  return (await response.json()).rows;
}

export function submitRun(scene: SceneKey, mode: Mode, attempts: Attempt[], score: number, streak: number) {
  saveLocalBest(scene, mode, score, streak);
  const player = readPlayer();
  if (!player) return undefined;
  return boardRequest({ action: "submit", ...player, scene, mode, attempts }).catch(() => null);
}

export default function BlitzBoard({ scene, mode, label, result, submission, children }: {
  scene: SceneKey; mode: Mode; label: string; children?: React.ReactNode; result?: boolean; submission?: ReturnType<typeof submitRun>;
}) {
  const [player, setPlayer] = useState<Player | null>(readPlayer);
  const [name, setName] = useState("");
  const page = usePathname() === "/leaderboard";
  const params = useSearchParams();
  const [tab, setTab] = useState(mode);
  const filter = page ? mode : tab;
  const setFilter = (next: Mode) => page ? updateQuery({mode:next}) : setTab(next);
  const [shared, setRows] = useState<Row[] | null>();
  const [localTab, setLocalTab] = useState(false);
  const device = page ? params.get("board") === "device" : localTab;
  const setDevice = (on:boolean) => page ? updateQuery({board:on ? "device" : null}) : setLocalTab(on);
  const local = device || shared === null;
  const rows = local ? localBoard(scene,filter) : shared;
  const myEntry = shared?.find(row => row.mine);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    let live = true;
    setRows(undefined);
    const request = submission && filter === mode && player && !retry
      ? submission : boardRequest({ action: "list", scene, mode: filter, key: player?.key });
    request.then(r => { if (live) setRows(r); }).catch(() => { if (live) setRows(null); });
    return () => { live = false; };
  }, [scene, filter, mode, player, submission, retry]);

  const [joining, setJoining] = useState(false);
  const join = async () => {
    if (joining) return;
    setError("");
    const pending = STORAGE + ".pending";
    let p: Player;
    try {
      // Reuse the key if the server committed a join but its response was lost.
      p = player ?? { name: name.trim(), key: localStorage.getItem(pending) || crypto.randomUUID() };
      localStorage.setItem(pending, p.key);
    } catch { setError("Enable site storage to join the leaderboard."); return; }
    setJoining(true);
    try {
      await boardRequest({ action: "join", ...p, scene, mode: filter });
      localStorage.setItem(STORAGE, JSON.stringify(p));
      localStorage.removeItem(pending);
      setPlayer({ ...p });
    } catch {
      setError("We couldn’t confirm your entry. Please try again.");
    } finally { setJoining(false); }
  };
  const remove = async () => {
    if (!confirm) { setConfirm(true); return; }
    try {
      await boardRequest({ action: "remove", key: player?.key });
      localStorage.removeItem(STORAGE);
      setPlayer(null);
      setConfirm(false);
      setError("");
    } catch { setError("Couldn’t delete your scores. Try again when connected."); }
  };

  return (
    <>
      {!result && !device && (player ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[color:var(--m-border)] pb-2 text-sm">
          <span aria-live="polite">
            Playing as <strong>{player.name}</strong>
            {myEntry?.score === null && <span className="block text-xs text-[color:var(--m-muted)]">{label} · {filter === "sprint" ? "Sprint" : "Sudden Death"} · 0 points · No rounds yet</span>}
          </span>
          {shared && !myEntry && !confirm && (
            <button className="btn-chunk" disabled={joining} onClick={join}>{joining ? "Joining…" : "Join leaderboard"}</button>
          )}
          <button className="min-h-11 underline" disabled={joining} onClick={remove}>{confirm ? "Delete all my shared scores?" : "Leave leaderboard"}</button>
          {confirm && <button className="min-h-11" onClick={() => setConfirm(false)}>Cancel</button>}
        </div>
      ) : (
        <form className="rounded-xl border border-[color:var(--m-border)] bg-[color:var(--m-surface)] p-4 shadow-sm" onSubmit={e => { e.preventDefault(); if (validName(name.trim())) join(); }}>
          <div className="flex items-center gap-3">
            <Trophy />
            <div>
              <h2 className="text-lg font-bold">Join the Blitz leaderboard</h2>
              <p className="text-sm text-[color:var(--m-muted)]">Start at 0. Your first round earns you a rank.</p>
            </div>
          </div>
          <div className="my-3 flex flex-col gap-2 sm:flex-row">
            <input aria-label="Leaderboard nickname" disabled={joining} placeholder="Public nickname" required minLength={2} maxLength={20} autoComplete="off" value={name}
              onChange={e => setName(e.target.value)} className="min-h-11 min-w-0 flex-1 rounded-lg bg-[color:var(--m-canvas)] px-3" />
            <button type="submit" disabled={joining} className="btn-chunk disabled:opacity-50">{joining ? "Joining…" : "Join leaderboard"}</button>
          </div>
          <p className="text-xs leading-relaxed text-[color:var(--m-muted)]">Join all subjects and modes with one public nickname. Your best score and streak appear on each board. We check answers and timings to verify scores. Leave from this browser to remove your entries.</p>
          {name && !validName(name.trim()) && <p className="mt-1 text-xs">Use 2–20 letters, numbers, spaces, hyphens or underscores. Start with a letter or number.</p>}
        </form>
      ))}
      {error && <p role="alert">{error}</p>}
      {children}
      <section className="rounded-xl border border-[color:var(--m-border)] bg-[color:var(--m-surface)] p-4 shadow-md">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold">{page ? "All-time scores" :
              <button className="min-h-11 hover:underline" onClick={() => navigate("/leaderboard?subject=" + subjectFromScene(scene) + "&mode=" + filter)}>All-time leaderboard ↗</button>}</h2>
            <p className="text-sm text-[color:var(--m-muted)]">{label} · {local ? "This device" : "Public"} · Top 10</p>
          </div>
          <div className="flex rounded-xl bg-[color:var(--m-canvas)] p-1">
            {(["sprint", "sudden"] as const).map(m => (
              <button key={m} aria-pressed={m === filter} onClick={() => setFilter(m)}
                className="min-h-11 rounded-lg px-3 text-sm font-semibold aria-pressed:bg-primary aria-pressed:text-white">
                {m === "sprint" ? "Sprint" : "Sudden Death"}
              </button>
            ))}
          </div>
        </div>
        {shared === null ? (
          <p className="text-xs text-[color:var(--m-muted)]">Shared scores unavailable. Showing local bests. <button className="min-h-11 underline" onClick={() => setRetry(r => r+1)}>Refresh</button></p>
        ) : <button className="min-h-11 text-sm underline" onClick={() => setDevice(!device)}>{device ? "View public scores" : "View scores on this device"}</button>}
        <div aria-live="polite" className="my-3 text-sm">
          {rows === undefined ? "Loading scores…" : rows.length === 0 ? <p>No scores yet. Be the first to finish a round.</p> : (
            <table className="w-full text-right tabular-nums">
              <thead className="text-xs text-[color:var(--m-muted)]"><tr><th className="text-left">Rank</th><th className="text-left">Player</th><th>Streak</th><th>Score</th></tr></thead>
              <tbody>{rows.map(r => (
                <tr key={r.place} className={r.mine ? "bg-[color:var(--m-track)]" : ""}>
                  <td className="py-2 text-left">{r.score === null ? "—" : <Rank place={r.place} />}</td>
                  <th scope="row" className="break-all px-1 text-left">{r.name}{!!r.mine && " (you)"}{r.score === null && <span className="block break-normal text-xs font-normal text-[color:var(--m-muted)]">No rounds yet</span>}</th>
                  <td>{r.score === null ? "—" : r.streak}</td><td className="pl-2 font-bold">{(r.score ?? 0).toLocaleString()}</td>
                </tr>
              ))}</tbody>
            </table>
          )}
        </div>
        {local && <p className="text-xs text-[color:var(--m-muted)]">Local scores use your Mobic name. Reset local bests in the Blitz menu to clear them.</p>}
      </section>
    </>
  );
}
