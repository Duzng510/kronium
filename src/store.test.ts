import { afterEach, describe, expect, it } from "vitest";
import {
  LEGACY_STORAGE_KEY,
  MAX_EPOCH_MS,
  STORAGE_KEY,
  autoSaveAllowed,
  coerceNote,
  loadItems,
  parseImport,
  saveItems,
  serializeState,
} from "./store";
import { installStorage, uninstallStorage } from "./testLocalStorage";
import { notificationId } from "./time";
import type { ScheduleItem } from "./types";

const ARCHIVE_PREFIX = `${STORAGE_KEY}:corrupt:`;

// The shape the app itself writes, so a fixture only becomes "damaged" the way reality damages it.
const ROW: ScheduleItem = {
  id: "row-1",
  slotNumber: 1,
  title: "Học Tiếng Anh",
  daysOfWeek: [2],
  startTime: "19:30",
  endTime: "20:30",
  remindBeforeMinutes: 10,
  note: "",
  enabled: true,
  colorId: 0,
  group: "",
};

const TRUNCATED = '[{"id":"row-1","slotNum';
const NOT_AN_ARRAY = '{"items":[]}';

function archiveKeys(): string[] {
  const stored = localStorage as unknown as { key(index: number): string | null; length: number };
  const names: string[] = [];
  for (let index = 0; index < stored.length; index += 1) {
    const key = stored.key(index);
    if (key && key.startsWith(ARCHIVE_PREFIX)) names.push(key);
  }
  return names;
}

describe("loadItems against damaged storage", () => {
  afterEach(() => uninstallStorage());

  it("reports a truncated schedule as corrupt instead of as an empty one", () => {
    const probe = installStorage({ [STORAGE_KEY]: TRUNCATED });
    const report = loadItems();

    expect(report.origin).toBe("corrupt");
    expect(report.items).toEqual([]);
    expect(report.detail).toContain(ARCHIVE_PREFIX);
    // Reading must never write to the schedule key, and `"[]"` must never be sent to it.
    expect(probe.writes().filter((write) => write.key === STORAGE_KEY)).toEqual([]);
    expect(probe.writes().map((write) => write.value)).not.toContain("[]");
    expect(localStorage.getItem(STORAGE_KEY)).toBe(TRUNCATED);
  });

  it("parks the unreadable bytes under an archive key holding exactly what was stored", () => {
    installStorage({ [STORAGE_KEY]: TRUNCATED });
    const report = loadItems();

    const archives = archiveKeys();
    expect(archives).toHaveLength(1);
    expect(localStorage.getItem(archives[0])).toBe(TRUNCATED);
    expect(report.detail).toContain(archives[0]);
  });

  it("does not archive the same bytes twice across reloads", () => {
    installStorage({ [STORAGE_KEY]: TRUNCATED });
    loadItems();
    const probe = installStorage({
      [STORAGE_KEY]: TRUNCATED,
      ...Object.fromEntries(archiveKeys().map((key) => [key, TRUNCATED])),
    });
    loadItems();

    expect(archiveKeys()).toHaveLength(1);
    expect(probe.writes()).toEqual([]);
  });

  it("treats an empty array as a legal schedule and keeps trusting the key", () => {
    const probe = installStorage({ [STORAGE_KEY]: "[]" });
    const report = loadItems();

    expect(report.origin).toBe("current");
    expect(report.detail).toBeNull();
    expect(report.items).toEqual([]);
    expect(archiveKeys()).toEqual([]);
    expect(probe.writes()).toEqual([]);
  });

  it("reports a stored object instead of an array as corrupt", () => {
    installStorage({ [STORAGE_KEY]: NOT_AN_ARRAY });
    const report = loadItems();

    expect(report.origin).toBe("corrupt");
    expect(report.detail).toContain("mảng");
  });

  it("counts a row that will not fit the schema as damage and still shows the rows that survived", () => {
    installStorage({ [STORAGE_KEY]: JSON.stringify([ROW, { note: "không có tiêu đề" }]) });
    const report = loadItems();

    expect(report.origin).toBe("corrupt");
    expect(report.items.map((item) => item.title)).toEqual([ROW.title]);
    expect(report.detail).toContain("1 mục");
    expect(localStorage.getItem(archiveKeys()[0])).toContain("không có tiêu đề");
  });

  it("leaves a damaged v1 key alone instead of migrating an empty list into v2", () => {
    const probe = installStorage({ [LEGACY_STORAGE_KEY]: TRUNCATED });
    const report = loadItems();

    expect(report.origin).toBe("corrupt");
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    expect(localStorage.getItem(LEGACY_STORAGE_KEY)).toBe(TRUNCATED);
    expect(probe.writes().map((write) => write.key)).toEqual([expect.stringContaining(":corrupt:")]);
  });

  it("still migrates a readable v1 key and never rewrites v1", () => {
    const probe = installStorage({ [LEGACY_STORAGE_KEY]: JSON.stringify([ROW]) });
    const report = loadItems();

    expect(report.origin).toBe("migrated");
    expect(report.detail).toBeNull();
    expect(localStorage.getItem(STORAGE_KEY)).toContain(ROW.title);
    expect(localStorage.getItem(LEGACY_STORAGE_KEY)).toBe(JSON.stringify([ROW]));
    expect(probe.writes().map((write) => write.key)).toEqual([STORAGE_KEY]);
  });

  it("seeds only when neither key has ever existed", () => {
    const probe = installStorage();
    const report = loadItems();

    expect(report.origin).toBe("seeded");
    expect(report.items).toHaveLength(3);
    expect(probe.writes().map((write) => write.key)).toEqual([STORAGE_KEY]);
  });
});

describe("autoSaveAllowed", () => {
  it("halts the write for a corrupt read and allows it for every honest one", () => {
    expect(autoSaveAllowed("corrupt")).toBe(false);
    expect(autoSaveAllowed("current")).toBe(true);
    expect(autoSaveAllowed("migrated")).toBe(true);
    expect(autoSaveAllowed("seeded")).toBe(true);
  });

  it("is the guard that keeps the corrupted key out of the mount-effect sequence", () => {
    const probe = installStorage({ [STORAGE_KEY]: TRUNCATED });
    const report = loadItems();

    if (autoSaveAllowed(report.origin)) saveItems(report.items);

    expect(autoSaveAllowed(report.origin)).toBe(false);
    expect(probe.writes().filter((write) => write.key === STORAGE_KEY)).toEqual([]);
    expect(localStorage.getItem(STORAGE_KEY)).toBe(TRUNCATED);

    // Skipping the guard is the bug itself, kept visible: the same two lines destroy the schedule on `main`.
    saveItems(report.items);
    expect(localStorage.getItem(STORAGE_KEY)).toBe("[]");
  });
});

// The panel at src/components/NotesPanel.tsx:145 hands `note.updatedAt` straight to Intl, and Intl throws
// RangeError on an Invalid Date — one absurd number in a backup file white-screens the whole app.
describe("note timestamps against the range a Date can hold", () => {
  afterEach(() => uninstallStorage());

  it("clamps an absurd updatedAt so the notes panel keeps formatting it", () => {
    const result = coerceNote({ text: "Ôn", updatedAt: 1e20 }, 0);
    if (!("note" in result)) throw new Error(result.error);

    expect(result.note.updatedAt).toBe(MAX_EPOCH_MS);
    expect(Number.isNaN(new Date(result.note.updatedAt).getTime())).toBe(false);
    expect(() => new Intl.DateTimeFormat("vi-VN").format(new Date(result.note.updatedAt))).not.toThrow();
  });

  it("falls back to now for every value a Date cannot name", () => {
    const before = Date.now();
    for (const value of [Number.NaN, Number.POSITIVE_INFINITY, -1e20, -1, "1700000000000", null, undefined]) {
      const result = coerceNote({ text: "Ôn", updatedAt: value }, 0);
      expect("note" in result).toBe(true);
      if ("note" in result) expect(result.note.updatedAt).toBeGreaterThanOrEqual(before);
    }
  });

  it("keeps a note whose whole history is a bogus stamp instead of dropping it", () => {
    const result = coerceNote({ text: "Ôn", createdAt: 1e20, updatedAt: 0 }, 0);
    if (!("note" in result)) throw new Error(result.error);

    expect(result.note.createdAt).toBe(MAX_EPOCH_MS);
    expect(result.note.updatedAt).toBe(MAX_EPOCH_MS);
  });

  it("carries an absurd stamp through a real import file without losing the note", () => {
    const json = JSON.stringify({
      app: "kronium",
      version: 3,
      items: [ROW],
      notes: [{ id: "n1", text: "Từ vựng", createdAt: 1e20, updatedAt: 1e20, pinned: false }],
    });
    const parsed = parseImport(json);

    expect(parsed.error).toBeNull();
    expect(parsed.notes).toHaveLength(1);
    const [note] = parsed.notes ?? [];
    expect(note.updatedAt).toBe(MAX_EPOCH_MS);
    expect(() => new Intl.DateTimeFormat("vi-VN").format(new Date(note.updatedAt))).not.toThrow();
  });
});

// Emptying the schedule is legal (README §Data: "delete every entry and the app will not re-seed itself"), so a
// backup of that state has to be restorable — otherwise the only way back from a wipe is to keep the wipe.
describe("parseImport of a schedule with no items", () => {
  afterEach(() => uninstallStorage());

  const NOTE = { id: "n1", text: "Để dành", createdAt: 1_700_000_000_000, updatedAt: 1_700_000_000_000, pinned: true };

  it("round-trips a backup that legitimately holds no items", () => {
    const parsed = parseImport(serializeState([], [NOTE], null));

    expect(parsed.error).toBeNull();
    expect(parsed.items).toEqual([]);
    expect(parsed.notes).toEqual([NOTE]);
  });

  it("reads the notes of a bare `items: []` file instead of stopping at the error", () => {
    const parsed = parseImport(
      JSON.stringify({ app: "kronium", version: 3, items: [], notes: [{ ...NOTE, pinned: false }] }),
    );

    expect(parsed.error).toBeNull();
    expect(parsed.notes?.map((note) => note.text)).toEqual([NOTE.text]);
  });

  it("accepts a bare empty array, the v1 shape", () => {
    const parsed = parseImport("[]");

    expect(parsed.error).toBeNull();
    expect(parsed.items).toEqual([]);
    expect(parsed.notes).toBeNull();
  });

  it("still refuses a file whose every row is junk: that is a wipe pretending to be a backup", () => {
    const parsed = parseImport(JSON.stringify({ app: "kronium", version: 3, items: [{ note: "không tiêu đề" }] }));

    expect(parsed.error).toContain("Không có mục lịch hợp lệ nào");
    expect(parsed.notes).toBeNull();
  });

  it("still refuses a file with no items array at all", () => {
    const parsed = parseImport(JSON.stringify({ app: "kronium", version: 3, notes: [] }));

    expect(parsed.error).toContain("thiếu mảng");
  });
});

// `id` is what the sheet, the toggle and the delete match on, and it is the React key of both lists
// (src/components/NotesPanel.tsx:101). Two rows with one id are one row that cannot be edited apart.
describe("duplicate ids", () => {
  afterEach(() => uninstallStorage());

  const sameId = { ...ROW, id: "clash", slotNumber: 1 };
  const sameIdAgain = { ...ROW, id: "clash", slotNumber: 2, title: "Mục trùng id" };

  it("re-issues a clashing id on import and keeps both rows", () => {
    const parsed = parseImport(JSON.stringify({ app: "kronium", version: 3, items: [sameId, sameIdAgain] }));
    const ids = parsed.items.map((item) => item.id);

    expect(parsed.error).toBeNull();
    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(2);
    expect(parsed.items.map((item) => item.title)).toEqual([ROW.title, "Mục trùng id"]);
    expect(parsed.warnings.join(" ")).toContain("bị trùng");
  });

  it("leaves slotNumber alone while re-issuing, because the alarm id is built from it", () => {
    const parsed = parseImport(JSON.stringify({ app: "kronium", version: 3, items: [sameId, sameIdAgain] }));

    expect(parsed.items.map((item) => item.slotNumber)).toEqual([1, 2]);
    expect(parsed.items.map((item) => notificationId(item.slotNumber, 0))).toEqual([
      notificationId(1, 0),
      notificationId(2, 0),
    ]);
  });

  it("re-issues a clashing note id and says so once", () => {
    const stamp = 1_700_000_000_000;
    const parsed = parseImport(
      JSON.stringify({
        app: "kronium",
        version: 3,
        items: [ROW],
        notes: [
          { id: "clash", text: "Ghi chú một", createdAt: stamp, updatedAt: stamp, pinned: false },
          { id: "clash", text: "Ghi chú hai", createdAt: stamp + 1, updatedAt: stamp + 1, pinned: false },
        ],
      }),
    );
    const ids = (parsed.notes ?? []).map((note) => note.id);

    expect(new Set(ids).size).toBe(2);
    expect((parsed.notes ?? []).map((note) => note.text).sort()).toEqual(["Ghi chú hai", "Ghi chú một"]);
    expect(parsed.warnings.some((line) => line.includes("ghi chú bị trùng"))).toBe(true);
  });

  it("repairs a stored schedule with one shared id instead of quarantining it", () => {
    installStorage({ [STORAGE_KEY]: JSON.stringify([sameId, sameIdAgain]) });
    const report = loadItems();

    expect(report.origin).toBe("current");
    expect(report.detail).toBeNull();
    expect(report.items).toHaveLength(2);
    expect(new Set(report.items.map((item) => item.id)).size).toBe(2);
  });
});
