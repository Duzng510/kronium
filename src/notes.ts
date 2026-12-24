import type { LoadOrigin, Note } from "./types";
import { coerceNote, dedupeIds, quarantine, readStoredArray } from "./store";

/** Own key, like `kronium:v1:pomodoro` — an older build never reads it, so nothing migrates. */
export const NOTES_KEY = "kronium:v1:notes";

/**
 * The single ordering rule. Both the panel and `saveNotes` call it, so the stored array and the screen can
 * not drift, and an export carries the same order the user was looking at.
 */
export function sortNotes(notes: readonly Note[]): Note[] {
  return [...notes].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt);
}

/** Blank text is rejected here and by `coerceNote`, so a stored note is never empty. */
export function createNote(rawText: string): Note | null {
  const result = coerceNote({ text: rawText }, 0);
  return "note" in result ? result.note : null;
}

/** An edit re-enters the same coercion as an import, so `text` can never be stored blank or oversized. */
export function editNote(note: Note, rawText: string): Note | null {
  const result = coerceNote({ ...note, text: rawText, updatedAt: Date.now() }, 0);
  return "note" in result ? result.note : null;
}

export function togglePin(note: Note): Note {
  return { ...note, pinned: !note.pinned };
}

export interface NotesRead {
  notes: Note[];
  /** `corrupt` halts the auto-save effect until the user restores or edits on purpose. */
  origin: LoadOrigin;
  detail: string | null;
}

/**
 * A damaged key reads as `corrupt`, never as "the user has no notes": the notes effect writes on every
 * change, so an empty list standing in for unreadable bytes would erase them.
 */
export function loadNotes(): NotesRead {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(NOTES_KEY);
  } catch {
    return { notes: [], origin: "current", detail: null };
  }
  if (raw === null) return { notes: [], origin: "current", detail: null };

  const read = readStoredArray(raw);
  if (read.detail !== null) {
    return { notes: [], origin: "corrupt", detail: quarantine(NOTES_KEY, raw, read.detail) };
  }

  const notes: Note[] = [];
  const rejected: string[] = [];
  for (const [index, entry] of read.entries.entries()) {
    const result = coerceNote(entry, index);
    if ("note" in result) notes.push(result.note);
    else rejected.push(result.error);
  }
  const reason =
    rejected.length === 0 ? null : `${rejected.length} ghi chú không đọc được: ${rejected.slice(0, 2).join(" ")}`;

  return {
    notes: sortNotes(dedupeIds(notes).rows),
    origin: reason === null ? "current" : "corrupt",
    detail: reason === null ? null : quarantine(NOTES_KEY, raw, reason),
  };
}

export function saveNotes(notes: readonly Note[]): void {
  try {
    localStorage.setItem(NOTES_KEY, JSON.stringify(sortNotes(notes)));
  } catch {
    // Out of storage, or the WebView blocks localStorage: the notes survive for this session only.
  }
}
