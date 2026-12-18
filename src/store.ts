import type { ScheduleItem } from "./types";
import { MAX_SLOT_NUMBER, endsAfterStart, isValidTime } from "./time";

export const STORAGE_KEY = "kronium:v1:items";
export const EXPORT_APP = "kronium";
export const EXPORT_VERSION = 1;

const MAX_TITLE = 120;
const MAX_NOTE = 500;

function uid(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `k-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown, fallback = ""): string {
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
  };
}

/** Ép một object chưa tin cậy về đúng schema; trả về lý do nếu không thể. */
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
    },
  };
}

/**
 * slotNumber phải là số dương, duy nhất, vì nó sinh ra notification ID.
 * Mục thiếu số hoặc trùng số sẽ được cấp lại số nhỏ nhất còn trống.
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
    },
    {
      title: "Nghỉ giữa giờ",
      daysOfWeek: [1, 2, 3, 4, 5],
      startTime: "10:00",
      endTime: "10:15",
      remindBeforeMinutes: 0,
      note: "Đứng dậy uống nước, nhìn xa 20 giây.",
      enabled: true,
    },
    {
      title: "Đi tập thể dục",
      daysOfWeek: [2, 4, 0],
      startTime: "17:30",
      endTime: "18:30",
      remindBeforeMinutes: 30,
      note: "Buổi chân + giãn cơ.",
      enabled: false,
    },
  ];
  return base.map((item, index) => ({ ...item, id: uid(), slotNumber: index + 1 }));
}

/** Chỉ seed khi key chưa từng tồn tại — người dùng xoá hết lịch thì giữ nguyên. */
export function loadItems(): ScheduleItem[] {
  let stored: string | null = null;
  try {
    stored = localStorage.getItem(STORAGE_KEY);
  } catch {
    return seedItems();
  }
  if (stored === null) {
    const seeded = seedItems();
    saveItems(seeded);
    return seeded;
  }
  try {
    const parsed: unknown = JSON.parse(stored);
    if (!Array.isArray(parsed)) return [];
    const items: ScheduleItem[] = [];
    for (const [index, raw] of parsed.entries()) {
      const result = coerceItem(raw, index);
      if ("item" in result) items.push(result.item);
    }
    return normalizeSlots(items).items;
  } catch {
    return [];
  }
}

export function saveItems(items: ScheduleItem[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Hết chỗ lưu hoặc WebView chặn localStorage: app vẫn chạy, chỉ mất tính bền vững.
  }
}

export function serializeItems(items: ScheduleItem[]): string {
  return JSON.stringify(
    {
      app: EXPORT_APP,
      version: EXPORT_VERSION,
      exportedAt: new Date().toISOString(),
      items,
    },
    null,
    2,
  );
}

export interface ImportResult {
  items: ScheduleItem[];
  warnings: string[];
  error: string | null;
}

/** Parse JSON người dùng chọn/điền; kiểm tra schema và tự gán lại slotNumber bị thiếu/trùng. */
export function parseImport(text: string): ImportResult {
  const empty: ImportResult = { items: [], warnings: [], error: null };
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ...empty, error: "File không phải JSON hợp lệ." };
  }

  const rawItems = Array.isArray(parsed)
    ? parsed
    : isRecord(parsed) && Array.isArray(parsed.items)
      ? parsed.items
      : null;

  if (!rawItems) {
    return { ...empty, error: "File thiếu mảng `items`. Định dạng mong muốn: { app, version, items: [...] }." };
  }
  if (isRecord(parsed) && parsed.app !== undefined && parsed.app !== EXPORT_APP) {
    return { ...empty, error: `File thuộc ứng dụng "${String(parsed.app)}", không phải Kronium.` };
  }

  const items: ScheduleItem[] = [];
  const warnings: string[] = [];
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
    return { items: [], warnings, error: `Không có mục lịch hợp lệ nào trong file.${detail}` };
  }

  const fixed = normalizeSlots(items);
  if (fixed.reassigned > 0) {
    warnings.push(`Đã gán lại ${fixed.reassigned} slotNumber bị thiếu hoặc trùng nhau.`);
  }
  return { items: fixed.items, warnings, error: null };
}
