import { afterEach, describe, expect, it } from "vitest";
import { LEGACY_STORAGE_KEY, STORAGE_KEY, autoSaveAllowed, loadItems, saveItems } from "./store";
import { installStorage, uninstallStorage } from "./testLocalStorage";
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
