/**
 * Revision notes: one Markdown file per topic at content/notes/<subject>/<topic id>.md.
 * An empty file means "not written yet". To mark a note as checked, put this on its first line:
 *   <!-- reviewed: Mrs Khan, 2026-12-01 -->
 */
import type { Subject } from "@/types/mobic";

export type NoteStatus = "blank" | "draft" | "reviewed";
export interface Note {
  status: NoteStatus;
  /** the Markdown, without the header comments */
  body: string;
  reviewedBy?: string;
  writtenBy?: string;
  /** e.g. "2026-12-01" */
  updated?: string;
}

const cache = new Map<string, Note>();

/** Header comments on the first lines: <!-- written: Name --> <!-- reviewed: Name --> <!-- updated: 2026-12-01 --> */
export function parseNote(raw: string): Note {
  let text = raw.trim();
  if (!text) return { status: "blank", body: "" };
  const note: Note = { status: "draft", body: "" };
  for (;;) {
    const m = /^<!--\s*(written|reviewed|updated):\s*(.+?)\s*-->\s*/i.exec(text);
    if (!m) break;
    const k = m[1].toLowerCase();
    if (k === "written") note.writtenBy = m[2];
    else if (k === "reviewed") {
      note.reviewedBy = m[2];
      note.status = "reviewed";
    } else note.updated = m[2];
    text = text.slice(m[0].length);
  }
  note.body = text.trim();
  return note.body ? note : { status: "blank", body: "" };
}

export async function loadNote(subject: Subject, topicId: string): Promise<Note> {
  const k = `${subject}/${topicId}`;
  const hit = cache.get(k);
  if (hit) return hit;
  let note: Note;
  try {
    const mod = await import(`@/content/notes/${subject}/${topicId}.md`);
    note = parseNote(String(mod.default ?? mod));
  } catch {
    note = { status: "blank", body: "" };
  }
  cache.set(k, note);
  return note;
}

export const NOTE_LABEL: Record<NoteStatus, string> = { blank: "Coming soon", draft: "Draft", reviewed: "Checked by a teacher" };

/* ---- "I've read this" ticks, on this device ---- */
const READ_KEY = "mobic.notesread.v1";
export const readNotes = (): Record<string, string> => {
  try {
    return JSON.parse(localStorage.getItem(READ_KEY) ?? "{}") ?? {};
  } catch {
    return {};
  }
};
export const setNoteRead = (subject: Subject, topicId: string, on: boolean) => {
  try {
    const all = readNotes();
    const k = `${subject}:${topicId}`;
    if (on) all[k] = new Date().toISOString().slice(0, 10);
    else delete all[k];
    localStorage.setItem(READ_KEY, JSON.stringify(all));
  } catch {
    /* ignore */
  }
};
