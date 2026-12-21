import { isContentGame, type ContentGameId } from "./games";
import { SUBJECT_LIST } from "./subjects";
import type { Subject } from "@/types/mobic";

export const sections = ["home", "chat", "exam", "practice", "progress", "notes", "topic", "games", "blitz", "chess", "flashcards", "practicals", "leaderboard"] as const;
export type View = typeof sections[number] | ContentGameId;
export type Params = Record<string,string | number | undefined | null>;
export const panels = ["settings", "courses", "history", "tour"] as const;
export const roomPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function courseId(value?: string | null) {
  return SUBJECT_LIST.find(s => [s.id, s.game.scene, s.name.toLowerCase().replaceAll(" ", "-")].includes(value ?? ""))?.id;
}
export function pathFor(view: View) {
  if (view === "home") return "/";
  if (view === "exam") return "/papers";
  return isContentGame(view) ? "/games/" + view : "/" + view;
}
export function parseRoute(path: string, params: Pick<URLSearchParams,"get"|"has">) {
  const parts = path.split("/").filter(Boolean);
  const [section, sub, mode] = parts;
  const legacy = params.get("view") || (params.has("host") || params.has("room") || params.get("mode") === "friend" ? "chess" : "home");
  const name = section || legacy;
  const panel = panels.find(p => p === name);
  const target = name === "papers" ? "exam" : name === "games" && sub ? sub : panel ? "home" : name;
  const view = sections.find(v => v === target) ?? (isContentGame(target) ? target : null);
  const valid = parts.length <= 1 ||
    (parts.length === 2 && (section === "games" && isContentGame(sub) ||
      section === "chess" && roomPattern.test(sub) || section === "topic" && /^[a-z0-9-]+$/i.test(sub))) ||
    (section === "blitz" && parts.length <= 3 && !!courseId(sub) && (!mode || ["sprint","sudden"].includes(mode)));
  return {
    valid: !!view && valid, view: view ?? "home", panel: params.get("panel") || panel,
    subject: courseId(section === "blitz" && sub ? sub : params.get("subject")),
    year: params.get("year") === "12" ? 12 as const : params.get("year") === "13" ? 13 as const : undefined,
    room: section === "chess" && sub ? sub : params.get("room"),
    topic: section === "topic" && sub ? sub : params.get("topic"),
    mode: section === "blitz" && mode ? mode : params.get("mode"),
  };
}

export function pageUrl(view: View, subject: Subject, year: number, extra: Params = {}) {
  const q = new URLSearchParams();
  for (const [k,v] of Object.entries({subject,year,...extra})) if (v != null) q.set(k,String(v));
  return pathFor(view) + "?" + q;
}

// App Router integrates the native history API with usePathname and useSearchParams.
// Only accept internal paths. No user-provided redirect URLs are followed.
export function navigate(path: string, replace = false) {
  const next = new URL(path, location.origin);
  if (next.origin !== location.origin || next.href === location.href) return;
  if (replace) window.history.replaceState(null, "", next.href);
  else window.history.pushState(null, "", next.href);
}
export function updateQuery(patch: Params, replace = false) {
  const next = new URL(location.href);
  for (const [k,v] of Object.entries(patch)) {
    if (v == null || v === "") next.searchParams.delete(k);
    else next.searchParams.set(k, String(v));
  }
  navigate(next.href, replace);
}
export function currentRoute() {
  return parseRoute(location.pathname, new URLSearchParams(location.search));
}
export function shareOrigin() {
  return location.hostname === "mobicai.vercel.app" || location.hostname === "mobicai.com"
    ? "https://www.mobicai.com" : location.origin;
}
