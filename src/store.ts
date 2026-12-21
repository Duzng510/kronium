import type { LoadOrigin, Note, ScheduleItem } from "./types";
import { DEFAULT_COLOR_ID, clampColorId } from "./theme";
import { MAX_SLOT_NUMBER, endsAfterStart, isValidTime } from "./time";

export const STORAGE_KEY = "kronium:v2:items";
/** The v1 schema is no longer written; it is read once to migrate. */
export const LEGACY_STORAGE_KEY = "kronium:v1:items";
export const EXPORT_APP = "kronium";
/** v2 added `colorId`/`group`; v3 added the `notes` array to the same file. */
export const EXPORT_VERSION = 3;

const MAX_TITLE = 120;
export const MAX_NOTE = 500;
export const MAX_GROUP = 24;

export function uid(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `k-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function text(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function clampSlot(value: number): number {
  return Math.min(Math.max(Math.trunc(value), 1), MAX_SLOT_NUMBER);
}

export function nextSlotNumber(items: ScheduleItem[]): number {
  const highest = items.reduce((max, item) => Math.max(max, item.slotNumber), 0);
  return clampSlot(highest + 1);
}

export function createBlankItem(slotNumber: number): ScheduleItem {
  return {
    id: uid(),
    slotNumber: clampSlot(slotNumber),
    title: "",
    daysOfWeek: [new Date().getDay()],
    startTime: "08:00",
    endTime: "09:00",
    remindBeforeMinutes: 10,
    note: "",
    enabled: true,
    colorId: DEFAULT_COLOR_ID,
    group: "",
  };
}

/** Force an untrusted object into the schema; return the reason when that is not possible. */
export function coerceItem(raw: unknown, index: number): { item: ScheduleItem } | { error: string } {
  if (!isRecord(raw)) return { error: `Mục thứ ${index + 1} không phải object.` };

  const title = text(raw.title).trim();
  if (!title) return { error: `Mục thứ ${index + 1} thiếu tiêu đề.` };

  const startTime = text(raw.startTime);
  const endTime = text(raw.endTime);
  if (!isValidTime(startTime)) return { error: `"${title}": startTime phải theo dạng HH:mm.` };
  if (!isValidTime(endTime)) return { error: `"${title}": endTime phải theo dạng HH:mm.` };
  if (!endsAfterStart(startTime, endTime)) {
    return { error: `"${title}": endTime (${endTime}) phải lớn hơn startTime (${startTime}).` };
  }

  const rawDays = Array.isArray(raw.daysOfWeek) ? raw.daysOfWeek : [];
  const daysOfWeek = [...new Set(rawDays.filter((day): day is number => Number.isInteger(day) && day >= 0 && day <= 6))].sort();
  if (daysOfWeek.length === 0) return { error: `"${title}": daysOfWeek phải chứa ít nhất một thứ hợp lệ (0-6).` };

  const remind = Number.isInteger(raw.remindBeforeMinutes)
    ? Math.min(Math.max(raw.remindBeforeMinutes as number, 0), 1439)
    : 10;

  const slot = Number.isInteger(raw.slotNumber) && (raw.slotNumber as number) > 0
    ? clampSlot(raw.slotNumber as number)
    : 0;

  return {
    item: {
      id: text(raw.id).trim() || uid(),
      slotNumber: slot,
      title: title.slice(0, MAX_TITLE),
      daysOfWeek,
      startTime,
      endTime,
      remindBeforeMinutes: remind,
      note: text(raw.note).slice(0, MAX_NOTE),
      enabled: raw.enabled === undefined ? true : raw.enabled === true,
      colorId: clampColorId(raw.colorId),
      group: text(raw.group).trim().slice(0, MAX_GROUP),
    },
  };
}

/**
 * slotNumber must be a positive, unique number because it generates the notification ID.
 * An item with a missing or duplicated number is issued the lowest free one.
 */
function normalizeSlots(items: ScheduleItem[]): { items: ScheduleItem[]; reassigned: number } {
  const used = new Set<number>();
  let cursor = 0;
  let reassigned = 0;

  const result = items.map((item) => {
    const keep = item.slotNumber > 0 && !used.has(item.slotNumber);
    let slot = item.slotNumber;
    if (!keep) {
      reassigned += 1;
      do {
        cursor += 1;
      } while (used.has(cursor));
      slot = clampSlot(cursor);
    }
    used.add(slot);
    return { ...item, slotNumber: slot };
  });

  return { items: result, reassigned };
}

export interface AppendResult {
  items: ScheduleItem[];
  added: ScheduleItem[];
  skipped: string[];
}

/**
 * Append generated rows (a template) to the list the user already has. Each row goes through `coerceItem`, the
 * same guard an imported file passes, and `normalizeSlots` runs with the existing items first — so every row
 * already on the device keeps its `slotNumber`, and with it its notification id `1000 + slotNumber * 10 + jsDay`.
 */
export function appendItems(
  existing: ScheduleItem[],
  additions: readonly Omit<ScheduleItem, "id" | "slotNumber">[],
): AppendResult {
  const accepted: ScheduleItem[] = [];
  const skipped: string[] = [];
  for (const [index, row] of additions.entries()) {
    const result = coerceItem(row, index);
    if ("item" in result) accepted.push(result.item);
    else skipped.push(result.error);
  }
  const merged = normalizeSlots([...existing, ...accepted]);
  return { items: merged.items, added: merged.items.slice(existing.length), skipped };
}

function parseStoredArray(raw: string | null): ScheduleItem[] | null {
  if (raw === null) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const items: ScheduleItem[] = [];
    for (const [index, entry] of parsed.entries()) {
      const result = coerceItem(entry, index);
      if ("item" in result) items.push(result.item);
    }
    return normalizeSlots(items).items;
  } catch {
    return [];
  }
}

export function seedItems(): ScheduleItem[] {
  const base: Omit<ScheduleItem, "id" | "slotNumber">[] = [
    {
      title: "Học Tiếng Anh",
      daysOfWeek: [1, 3, 5],
      startTime: "19:30",
      endTime: "20:30",
      remindBeforeMinutes: 10,
      note: "Ôn từ vựng và nghe 1 bài.",
      enabled: true,
      colorId: 0,
      group: "Học thêm",
    },
    {
      title: "Nghỉ giữa giờ",
      daysOfWeek: [1, 2, 3, 4, 5],
      startTime: "10:00",
      endTime: "10:15",
      remindBeforeMinutes: 0,
      note: "Đứng dậy uống nước, nhìn xa 20 giây.",
      enabled: true,
      colorId: 3,
      group: "Cá nhân",
    },
    {
      title: "Đi tập thể dục",
      daysOfWeek: [2, 4, 0],
      startTime: "17:30",
      endTime: "18:30",
      remindBeforeMinutes: 30,
      note: "Buổi chân + giãn cơ.",
      enabled: false,
      colorId: 2,
      group: "Thể dục",
    },
  ];
  return base.map((item, index) => ({ ...item, id: uid(), slotNumber: index + 1 }));
}

export interface LoadReport {
  items: ScheduleItem[];
  origin: LoadOrigin;
}

/** An epoch-ms stamp from untrusted data: a finite positive number, else the fallback. */
function epochMs(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.trunc(value) : fallback;
}

/**
 * Force an untrusted object into the note schema. A note with no text is not a note, and `updatedAt` is
 * clamped to never precede `createdAt`, so a hand-edited file cannot produce a backwards timestamp.
 */
export function coerceNote(raw: unknown, index: number): { note: Note } | { error: string } {
  if (!isRecord(raw)) return { error: `Ghi chú thứ ${index + 1} không phải object.` };

  const body = text(raw.text).trim();
  if (!body) return { error: `Ghi chú thứ ${index + 1} trống.` };

  const now = Date.now();
  const createdAt = epochMs(raw.createdAt, now);
  const updatedAt = Math.max(epochMs(raw.updatedAt, now), createdAt);

  return {
    note: {
      id: text(raw.id).trim() || uid(),
      text: body.slice(0, MAX_NOTE),
      createdAt,
      updatedAt,
      pinned: raw.pinned === true,
    },
  };
}

/**
 * The v2 key wins. If only the v1 key exists, migrate one way into v2 and KEEP v1 so an older
 * app build can still read its data. Never re-seed once a migration has happened.
 */
export function loadItems(): LoadReport {
  let stored: string | null = null;
  let legacy: string | null = null;
  try {
    stored = localStorage.getItem(STORAGE_KEY);
    legacy = localStorage.getItem(LEGACY_STORAGE_KEY);
  } catch {
    return { items: seedItems(), origin: "seeded" };
  }

  if (stored !== null) {
    return { items: parseStoredArray(stored) ?? [], origin: "current" };
  }

  if (legacy !== null) {
    const migrated = parseStoredArray(legacy) ?? [];
    saveItems(migrated);
    return { items: migrated, origin: "migrated" };
  }

  const seeded = seedItems();
  saveItems(seeded);
  return { items: seeded, origin: "seeded" };
}

export function saveItems(items: ScheduleItem[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Out of storage, or the WebView blocks localStorage: the app keeps running, only persistence is lost.
  }
}

/** One file is one backup: the schedule and the notes travel together. */
export function serializeState(items: ScheduleItem[], notes: Note[]): string {
  return JSON.stringify(
    {
      app: EXPORT_APP,
      version: EXPORT_VERSION,
      exportedAt: new Date().toISOString(),
      items,
      notes,
    },
    null,
    2,
  );
}

export interface ImportResult {
  items: ScheduleItem[];
  /**
   * `null` means the file said nothing about notes (a v1/v2 file), so the stored notes must survive.
   * An array — including an empty one — is the file's own list and replaces what is on the device.
   */
  notes: Note[] | null;
  warnings: string[];
  error: string | null;
}

/** Parse the JSON the user picked or typed in; accepts v1, v2 and v3 files and re-assigns missing/duplicate slotNumbers. */
export function parseImport(input: string): ImportResult {
  const empty: ImportResult = { items: [], notes: null, warnings: [], error: null };
  let parsed: unknown;
  try {
    parsed = JSON.parse(input);
  } catch {
    return { ...empty, error: "File không phải JSON hợp lệ." };
  }

  const rawItems = Array.isArray(parsed)
    ? parsed
    : isRecord(parsed) && Array.isArray(parsed.items)
      ? parsed.items
      : null;

  if (!rawItems) {
    return { ...empty, error: "File thiếu mảng `items`. Định dạng mong muốn: { app, version, items: [...], notes: [...] }." };
  }
  if (isRecord(parsed) && parsed.app !== undefined && parsed.app !== EXPORT_APP) {
    return { ...empty, error: `File thuộc ứng dụng "${String(parsed.app)}", không phải Kronium.` };
  }

  const warnings: string[] = [];
  if (isRecord(parsed) && Number.isInteger(parsed.version) && (parsed.version as number) > EXPORT_VERSION) {
    warnings.push(
      `File ghi bởi bản Kronium mới hơn (version ${String(parsed.version)}); các trường lạ sẽ bị bỏ qua.`,
    );
  }

  const items: ScheduleItem[] = [];
  for (const [index, raw] of rawItems.entries()) {
    const result = coerceItem(raw, index);
    if ("error" in result) {
      warnings.push(`Bỏ qua ${result.error}`);
      continue;
    }
    items.push(result.item);
  }

  if (items.length === 0) {
    const detail = warnings[0] ? ` ${warnings[0]}` : "";
    return { items: [], notes: null, warnings, error: `Không có mục lịch hợp lệ nào trong file.${detail}` };
  }

  const fixed = normalizeSlots(items);
  if (fixed.reassigned > 0) {
    warnings.push(`Đã gán lại ${fixed.reassigned} slotNumber bị thiếu hoặc trùng nhau.`);
  }
  const notes = readNotesField(parsed, warnings);
  return { items: fixed.items, notes, warnings, error: null };
}

/** Coerce the optional `notes` field; a field full of junk is reported and treated as silent, never as a clear. */
function readNotesField(parsed: unknown, warnings: string[]): Note[] | null {
  if (!isRecord(parsed) || !Array.isArray(parsed.notes)) return null;
  if (parsed.notes.length === 0) return [];

  const notes: Note[] = [];
  for (const [index, raw] of parsed.notes.entries()) {
    const result = coerceNote(raw, index);
    if ("note" in result) notes.push(result.note);
    else warnings.push(`Bỏ qua ${result.error}`);
  }
  if (notes.length === 0) {
    warnings.push("Mục `notes` không có ghi chú hợp lệ nào — giữ nguyên ghi chú đang có trên máy.");
    return null;
  }
  return notes;
}
