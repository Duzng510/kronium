import type { Note } from "./types";
import { coerceNote } from "./store";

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

function parseStored(raw: string | null): Note[] {
  if (raw === null) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const notes: Note[] = [];
    for (const [index, entry] of parsed.entries()) {
      const result = coerceNote(entry, index);
      if ("note" in result) notes.push(result.note);
    }
    return sortNotes(notes);
  } catch {
    return [];
  }
}

export function loadNotes(): Note[] {
  try {
    return parseStored(localStorage.getItem(NOTES_KEY));
  } catch {
    return [];
  }
}

export function saveNotes(notes: readonly Note[]): void {
  try {
    localStorage.setItem(NOTES_KEY, JSON.stringify(sortNotes(notes)));
  } catch {
    // Out of storage, or the WebView blocks localStorage: the notes survive for this session only.
  }
}
