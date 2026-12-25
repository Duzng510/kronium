import type { LoadOrigin, Note, PomodoroBlob, PomodoroRecord, ScheduleItem } from "./types";
import { pomodoroForBlob, pomodoroFromBlob } from "./pomodoro.ts";
import { DEFAULT_COLOR_ID, clampColorId } from "./theme.ts";
import { MAX_SLOT_NUMBER, endsAfterStart, isValidTime } from "./time.ts";

export const STORAGE_KEY = "kronium:v2:items";
/** The v1 schema is no longer written; it is read once to migrate. */
export const LEGACY_STORAGE_KEY = "kronium:v1:items";
export const EXPORT_APP = "kronium";
/** v2 added `colorId`/`group`; v3 added the `notes` array; v4 added the `pomodoro` block. */
export const EXPORT_VERSION = 4;

export const MAX_TITLE = 120;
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

export interface StoredRead {
  entries: unknown[];
  /** Why the bytes cannot be trusted, in the user's language; null when they can. */
  detail: string | null;
}

/**
 * "Nothing stored" and "stored but unreadable" used to answer the same empty array, and the mount effect then
 * wrote that array back over the damaged key — the schedule and its alarms were gone. Telling them apart is
 * what lets the caller refuse the write, so the value of a missing key stays the caller's decision.
 */
export function readStoredArray(raw: string): StoredRead {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return { entries: [], detail: `JSON không parse được (${reason}).` };
  }
  if (!Array.isArray(parsed)) {
    return { entries: [], detail: `Giá trị đã lưu là ${parsed === null ? "null" : typeof parsed}, không phải mảng.` };
  }
  return { entries: parsed, detail: null };
}

/**
 * Copy bytes this build cannot read to `<key>:corrupt:<timestamp>` before anything can overwrite them. The
 * damaged key itself is left alone, so an identical reload reuses the archive instead of stacking copies.
 */
function archiveCorrupt(key: string, raw: string): string | null {
  const prefix = `${key}:corrupt`;
  try {
    for (let index = 0; index < localStorage.length; index += 1) {
      const name = localStorage.key(index);
      if (name !== null && name.startsWith(prefix) && localStorage.getItem(name) === raw) return name;
    }
    const name = `${prefix}:${Date.now()}`;
    localStorage.setItem(name, raw);
    return name;
  } catch {
    return null;
  }
}

/** Archive the bytes and say, in one line the toast can show, where they went. */
export function quarantine(key: string, raw: string, detail: string): string {
  const archived = archiveCorrupt(key, raw);
  return archived === null
    ? `${detail} localStorage từ chối ghi nên bản gốc không được sao lưu.`
    : `${detail} Bản gốc vẫn ở ${key} và được sao lưu tại ${archived}.`;
}

/**
 * `id` is the React key of both lists and the only thing the edit / toggle / delete handlers match on, so two
 * rows sharing one id are one row that cannot be addressed apart. Re-issuing is lossless: nothing the user sees
 * or the alarm layer uses derives from `id` — the notification id comes from `slotNumber`.
 */
export function dedupeIds<T extends { id: string }>(rows: T[]): { rows: T[]; reissued: number } {
  const seen = new Set<string>();
  let reissued = 0;
  const unique = rows.map((row) => {
    if (!seen.has(row.id)) {
      seen.add(row.id);
      return row;
    }
    reissued += 1;
    const fresh = { ...row, id: uid() };
    seen.add(fresh.id);
    return fresh;
  });
  return { rows: unique, reissued };
}

interface ItemsDecode {
  items: ScheduleItem[];
  detail: string | null;
}

/** Every stored row has to fit the schema: a row that does not is a row the next auto-save would delete. */
function decodeItems(raw: string): ItemsDecode {
  const read = readStoredArray(raw);
  if (read.detail !== null) return { items: [], detail: read.detail };

  const items: ScheduleItem[] = [];
  const rejected: string[] = [];
  for (const [index, entry] of read.entries.entries()) {
    const result = coerceItem(entry, index);
    if ("item" in result) items.push(result.item);
    else rejected.push(result.error);
  }
  const detail =
    rejected.length === 0 ? null : `${rejected.length} mục không đọc được: ${rejected.slice(0, 2).join(" ")}`;
  return { items: normalizeSlots(dedupeIds(items).rows).items, detail };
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
  /** Set only by a `corrupt` read: what failed and where the original bytes were parked. */
  detail: string | null;
}

/**
 * The one rule every auto-save effect obeys. While a read came back damaged the list on screen is not the whole
 * schedule, so writing it would delete rows the user cannot see; the mutators flip the origin to `current` the
 * moment the person acts on purpose.
 */
export function autoSaveAllowed(origin: LoadOrigin): boolean {
  return origin !== "corrupt";
}

/**
 * The largest stamp a `Date` can hold (year 275760). Past it `new Date()` is Invalid and
 * `Intl.DateTimeFormat.prototype.format` throws `RangeError: Invalid time value` — a render failure the notes
 * panel cannot catch, so the bound belongs in the read rather than in a try/catch around the JSX.
 */
export const MAX_EPOCH_MS = 8_640_000_000_000;

/** An epoch-ms stamp from untrusted data: a finite positive number clamped into what a `Date` can hold, else the fallback. */
function epochMs(value: unknown, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return fallback;
  return Math.min(Math.trunc(value), MAX_EPOCH_MS);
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
 * app build can still read its data. Never re-seed once a migration has happened, and never write
 * anything at all when the bytes on disk are damaged — a failed read is not an empty schedule.
 */
export function loadItems(): LoadReport {
  let stored: string | null = null;
  let legacy: string | null = null;
  try {
    stored = localStorage.getItem(STORAGE_KEY);
    legacy = localStorage.getItem(LEGACY_STORAGE_KEY);
  } catch {
    return { items: seedItems(), origin: "seeded", detail: null };
  }

  if (stored !== null) {
    const read = decodeItems(stored);
    if (read.detail === null) return { items: read.items, origin: "current", detail: null };
    return { items: read.items, origin: "corrupt", detail: quarantine(STORAGE_KEY, stored, read.detail) };
  }

  if (legacy !== null) {
    const read = decodeItems(legacy);
    if (read.detail !== null) {
      return { items: read.items, origin: "corrupt", detail: quarantine(LEGACY_STORAGE_KEY, legacy, read.detail) };
    }
    const migrated = read.items;
    saveItems(migrated);
    return { items: migrated, origin: "migrated", detail: null };
  }

  const seeded = seedItems();
  saveItems(seeded);
  return { items: seeded, origin: "seeded", detail: null };
}

export function saveItems(items: ScheduleItem[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Out of storage, or the WebView blocks localStorage: the app keeps running, only persistence is lost.
  }
}

/** One file is one backup: the schedule, the notes and the pomodoro stats travel together. */
export interface ExportFile {
  app: string;
  version: number;
  exportedAt: string;
  items: ScheduleItem[];
  notes: Note[];
  pomodoro?: PomodoroBlob;
}

/**
 * The state as one file. `pomodoroForBlob` is the only thing that turns a record into a block, so the running
 * session cannot ride along on a path nobody reviewed.
 */
export function buildBlob(items: ScheduleItem[], notes: Note[], pomodoro: PomodoroRecord | null): ExportFile {
  const blob: ExportFile = {
    app: EXPORT_APP,
    version: EXPORT_VERSION,
    exportedAt: new Date().toISOString(),
    items,
    notes,
  };
  const block = pomodoroForBlob(pomodoro);
  // Absent rather than null: an explicit null passes a key-exists check while failing a type check, which would
  // turn "this file says nothing about pomodoro" into a rejected row.
  if (block !== null) blob.pomodoro = block;
  return blob;
}

export function serializeState(items: ScheduleItem[], notes: Note[], pomodoro: PomodoroRecord | null): string {
  return JSON.stringify(buildBlob(items, notes, pomodoro), null, 2);
}

export interface ImportResult {
  items: ScheduleItem[];
  /**
   * `null` means the file said nothing about notes (a v1/v2 file), so the stored notes must survive.
   * An array — including an empty one — is the file's own list and replaces what is on the device.
   */
  notes: Note[] | null;
  /**
   * `null` means the file carried no usable `pomodoro` block, so the stats on the device must survive.
   * A block — even one with `days: {}` — is the file's own state and replaces what is stored.
   * It never contains a running session.
   */
  pomodoro: PomodoroBlob | null;
  warnings: string[];
  error: string | null;
}

/** Parse the JSON the user picked or typed in; accepts v1 through v4 files and re-assigns missing/duplicate slotNumbers. */
export function parseImport(input: string): ImportResult {
  const empty: ImportResult = { items: [], notes: null, pomodoro: null, warnings: [], error: null };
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

  // An empty `items` array is a backup of an emptied schedule, which is a state the app itself can produce.
  // Rows that were present and all failed to coerce are a different thing: restoring that would be a wipe.
  if (rawItems.length > 0 && items.length === 0) {
    const detail = warnings[0] ? ` ${warnings[0]}` : "";
    return { items: [], notes: null, pomodoro: null, warnings, error: `Không có mục lịch hợp lệ nào trong file.${detail}` };
  }

  const deduped = dedupeIds(items);
  if (deduped.reissued > 0) {
    warnings.push(`Đã cấp lại ${deduped.reissued} id mục lịch bị trùng nhau.`);
  }
  const fixed = normalizeSlots(deduped.rows);
  if (fixed.reassigned > 0) {
    warnings.push(`Đã gán lại ${fixed.reassigned} slotNumber bị thiếu hoặc trùng nhau.`);
  }
  const notes = readNotesField(parsed, warnings);
  const pomodoro = readPomodoroField(parsed, warnings);
  return { items: fixed.items, notes, pomodoro, warnings, error: null };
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
  const unique = dedupeIds(notes);
  if (unique.reissued > 0) {
    warnings.push(`Đã cấp lại ${unique.reissued} id ghi chú bị trùng nhau.`);
  }
  return unique.rows;
}

/**
 * Coerce the optional `pomodoro` field. A block that names none of the three fields is reported and treated as
 * silent, never as a clear; a block that carries a running session loses the session, because `endsAt` is an
 * absolute stamp from another machine's wall clock and replaying it fires an alert nobody asked for.
 */
function readPomodoroField(parsed: unknown, warnings: string[]): PomodoroBlob | null {
  if (!isRecord(parsed) || !isRecord(parsed.pomodoro)) return null;

  const block = pomodoroFromBlob(parsed.pomodoro);
  if (block === null) {
    warnings.push("Mục `pomodoro` không có dữ liệu hợp lệ nào — giữ nguyên thống kê đang có trên máy.");
    return null;
  }
  if (parsed.pomodoro.session !== null && parsed.pomodoro.session !== undefined) {
    warnings.push("Đã bỏ qua phiên pomodoro đang chạy trong file.");
  }
  return block;
}
