import { afterEach, describe, expect, it } from "vitest";
import { NOTES_KEY, loadNotes } from "./notes";
import { installStorage, uninstallStorage } from "./testLocalStorage";

const ARCHIVE_PREFIX = `${NOTES_KEY}:corrupt:`;
const NOTE = { id: "n1", text: "Ôn từ vựng", createdAt: 1_700_000_000_000, updatedAt: 1_700_000_000_000, pinned: false };

function archives(): string[] {
  const stored = localStorage as unknown as { key(index: number): string | null; length: number };
  const names: string[] = [];
  for (let index = 0; index < stored.length; index += 1) {
    const key = stored.key(index);
    if (key && key.startsWith(ARCHIVE_PREFIX)) names.push(key);
  }
  return names;
}

describe("loadNotes against damaged storage", () => {
  afterEach(() => uninstallStorage());

  it("keeps a missing key as an honest empty list", () => {
    const probe = installStorage();
    const read = loadNotes();

    expect(read.origin).toBe("current");
    expect(read.notes).toEqual([]);
    expect(read.detail).toBeNull();
    expect(probe.writes()).toEqual([]);
  });

  it("reports truncated bytes as corrupt and parks them under an archive key", () => {
    const probe = installStorage({ [NOTES_KEY]: '[{"text":"Ôn từ' });
    const read = loadNotes();

    expect(read.origin).toBe("corrupt");
    expect(read.notes).toEqual([]);
    expect(read.detail).toContain(ARCHIVE_PREFIX);
    expect(archives()).toHaveLength(1);
    expect(localStorage.getItem(archives()[0])).toBe('[{"text":"Ôn từ');
    expect(probe.writes()).toEqual([{ key: archives()[0], value: '[{"text":"Ôn từ' }]);
  });

  it("shows the notes that survived and still refuses the auto-save when one row is unreadable", () => {
    const damaged = JSON.stringify([NOTE, { text: "   " }]);
    const probe = installStorage({ [NOTES_KEY]: damaged });
    const result = loadNotes();

    expect(result.origin).toBe("corrupt");
    expect(result.notes.map((note) => note.text)).toEqual([NOTE.text]);
    expect(result.detail).toContain("1 ghi chú");
    // The only write the read is allowed to make is the archive copy.
    expect(probe.writes()).toEqual([{ key: archives()[0], value: damaged }]);
    expect(localStorage.getItem(NOTES_KEY)).toBe(damaged);
  });
});

describe("loadNotes against a stored id clash", () => {
  afterEach(() => uninstallStorage());

  it("re-issues the shared id and keeps the read honest", () => {
    installStorage({
      [NOTES_KEY]: JSON.stringify([
        { ...NOTE, id: "dup", text: "Ghi chú đầu" },
        { ...NOTE, id: "dup", text: "Ghi chú sau", updatedAt: 1_700_000_000_500 },
      ]),
    });
    const read = loadNotes();

    expect(read.origin).toBe("current");
    expect(read.detail).toBeNull();
    expect(read.notes.map((note) => note.text)).toEqual(["Ghi chú sau", "Ghi chú đầu"]);
    expect(new Set(read.notes.map((note) => note.id)).size).toBe(2);
  });
});
