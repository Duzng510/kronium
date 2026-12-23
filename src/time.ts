import type { ScheduleItem } from "./types";

export const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** Labels keyed by JS day number: 0 = CN ... 6 = T7. */
export const DAY_LABELS = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

/** Tab order shown in the app: Monday -> Sunday. */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

/** id = 1000 + slotNumber * 10 + jsDay, and it must stay < 2^31 - 1, so the slot ceiling is 214748264. */
export const MAX_SLOT_NUMBER = 214_748_264;

/** Notification reserved for the "Test thông báo sau 5 giây" button. */
export const TEST_NOTIFICATION_ID = 999;

/** Schedule notifications start at this ID. */
export const SCHEDULED_ID_BASE = 1000;

export function isValidTime(value: string): boolean {
  return TIME_PATTERN.test(value);
}

export function parseTime(value: string): { hour: number; minute: number } | null {
  const match = TIME_PATTERN.exec(value);
  if (!match) return null;
  return { hour: Number(match[1]), minute: Number(match[2]) };
}

export function toMinutes(value: string): number {
  const parsed = parseTime(value);
  if (!parsed) return Number.NaN;
  return parsed.hour * 60 + parsed.minute;
}

export function endsAfterStart(startTime: string, endTime: string): boolean {
  const start = toMinutes(startTime);
  const end = toMinutes(endTime);
  if (Number.isNaN(start) || Number.isNaN(end)) return false;
  return end > start;
}

export function dayLabel(jsDay: number): string {
  return DAY_LABELS[((jsDay % 7) + 7) % 7] ?? "?";
}

export function formatClock(value: Date): string {
  return `${String(value.getHours()).padStart(2, "0")}:${String(
    value.getMinutes(),
  ).padStart(2, "0")}`;
}

export interface FireSlot {
  /** Capacitor convention: Sunday = 1 ... Saturday = 7. */
  weekday: number;
  hour: number;
  minute: number;
  /** JS day (0..6) after subtracting the reminder lead — may step back into the previous day. */
  adjustedJsDay: number;
  /** true when the alert time lands on the day before the occurrence. */
  crossedMidnight: boolean;
}

/**
 * Alert time = startTime - remindBeforeMinutes, folded back into the 00:00-23:59 frame and shifted
 * to the matching weekday when it crosses midnight (00:05 minus 10 minutes -> 23:55 the day before).
 */
export function computeFireSlot(
  item: Pick<ScheduleItem, "startTime" | "remindBeforeMinutes">,
  jsDay: number,
): FireSlot {
  const start = parseTime(item.startTime) ?? { hour: 0, minute: 0 };
  const remind = Number.isInteger(item.remindBeforeMinutes)
    ? Math.min(Math.max(item.remindBeforeMinutes, 0), 1439)
    : 0;
  const rawMinutes = start.hour * 60 + start.minute - remind;
  const dayShift = Math.floor(rawMinutes / 1440);
  const normalizedMinutes = ((rawMinutes % 1440) + 1440) % 1440;
  const adjustedJsDay = ((jsDay + dayShift) % 7 + 7) % 7;
  return {
    weekday: adjustedJsDay + 1,
    hour: Math.floor(normalizedMinutes / 60),
    minute: normalizedMinutes % 60,
    adjustedJsDay,
    crossedMidnight: dayShift < 0,
  };
}

export function notificationId(slotNumber: number, jsDay: number): number {
  const id = SCHEDULED_ID_BASE + slotNumber * 10 + jsDay;
  if (!Number.isSafeInteger(id) || id <= TEST_NOTIFICATION_ID || id >= 2_147_483_647) {
    throw new RangeError(`slotNumber ${slotNumber} sinh ra notification ID không hợp lệ`);
  }
  return id;
}

export interface Occurrence {
  item: ScheduleItem;
  start: Date;
  end: Date;
}

export function startOfDay(value: Date): Date {
  const copy = new Date(value);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

/** Every occurrence within the next `horizonDays` days (today included), sorted by start time. */
export function listOccurrences(
  items: ScheduleItem[],
  now: Date,
  horizonDays = 7,
): Occurrence[] {
  const base = startOfDay(now);
  const found: Occurrence[] = [];
  for (const item of items) {
    const start = parseTime(item.startTime);
    const end = parseTime(item.endTime);
    if (!start || !end) continue;
    for (let offset = 0; offset <= horizonDays; offset += 1) {
      const day = new Date(base);
      day.setDate(base.getDate() + offset);
      if (!item.daysOfWeek.includes(day.getDay())) continue;
      const from = new Date(day);
      from.setHours(start.hour, start.minute, 0, 0);
      const to = new Date(day);
      to.setHours(end.hour, end.minute, 0, 0);
      found.push({ item, start: from, end: to });
    }
  }
  return found.sort((a, b) => a.start.getTime() - b.start.getTime());
}

export function pickOngoing(list: Occurrence[], now: Date): Occurrence | null {
  const stamp = now.getTime();
  for (const occurrence of list) {
    if (occurrence.start.getTime() <= stamp && stamp < occurrence.end.getTime()) {
      return occurrence;
    }
  }
  return null;
}

export function pickNext(list: Occurrence[], now: Date): Occurrence | null {
  const stamp = now.getTime();
  return list.find((occurrence) => occurrence.start.getTime() > stamp) ?? null;
}

export function countdownText(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(total / 86_400);
  const hours = Math.floor((total % 86_400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  if (days > 0) return `${days} ngày ${hours} giờ`;
  if (hours > 0) return `${hours} giờ ${minutes} phút`;
  if (minutes > 0) return `${minutes} phút ${String(seconds).padStart(2, "0")} giây`;
  return `${seconds} giây`;
}

export function relativeDayLabel(start: Date, now: Date): string {
  const days = Math.round(
    (startOfDay(start).getTime() - startOfDay(now).getTime()) / 86_400_000,
  );
  if (days <= 0) return "Hôm nay";
  if (days === 1) return "Ngày mai";
  return `Thứ ${dayLabel(start.getDay())}`;
}

export const REMINDER_CHOICES = [0, 5, 10, 15, 30, 60, 120] as const;

export function reminderLabel(minutes: number): string {
  if (minutes === 0) return "Đúng giờ";
  if (minutes < 60) return `${minutes} phút trước`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours} giờ trước` : `${hours} giờ ${rest} phút trước`;
}

/**
 * Weekday list collapsed into ranges: [1,2,3,4,5] reads "T2–T5" instead of five bare labels.
 * A row has ~176px of text width next to the switch, and six labels ate enough of it that the
 * title truncated first. Runs are walked in Monday-first order so the weekend folds into T6–CN.
 */
export function dayRangeLabel(daysOfWeek: readonly number[]): string {
  const ordered = WEEK_ORDER.filter((day) => daysOfWeek.includes(day));
  if (ordered.length === 0) return "Chưa chọn ngày";
  if (ordered.length === 7) return "Mỗi ngày";

  const parts: string[] = [];
  let runStart = 0;
  for (let i = 1; i <= ordered.length; i += 1) {
    const continues =
      i < ordered.length && WEEK_ORDER.indexOf(ordered[i]) === WEEK_ORDER.indexOf(ordered[i - 1]) + 1;
    if (continues) continue;
    const run = ordered.slice(runStart, i);
    parts.push(run.length > 1 ? `${DAY_LABELS[run[0]]}–${DAY_LABELS[run[run.length - 1]]}` : DAY_LABELS[run[0]]);
    runStart = i;
  }
  return parts.join(" ");
}
