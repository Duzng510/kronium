import { Capacitor } from "@capacitor/core";
import type { PermissionState } from "@capacitor/core";
import { LocalNotifications, Weekday } from "@capacitor/local-notifications";
import type { LocalNotificationSchema } from "@capacitor/local-notifications";
import type { PomodoroSession, ScheduleItem } from "./types";
import { createSyncGuard } from "./syncGuard";
import {
  SCHEDULED_ID_BASE,
  TEST_NOTIFICATION_ID,
  computeFireSlot,
  dayLabel,
  isValidTime,
  notificationId,
} from "./time";

export const CHANNEL_ID = "kronium-alerts";
const CHANNEL_NAME = "Lịch trình Kronium";
const CHANNEL_DESCRIPTION = "Báo thức cho các mục trong thời gian biểu Kronium.";
const TEST_DELAY_MS = 5000;

export const isNative = Capacitor.isNativePlatform();

/** JS day (0 = Sunday) -> Capacitor's Weekday (Sunday = 1 ... Saturday = 7). */
const WEEKDAY_BY_JS_DAY: readonly Weekday[] = [
  Weekday.Sunday,
  Weekday.Monday,
  Weekday.Tuesday,
  Weekday.Wednesday,
  Weekday.Thursday,
  Weekday.Friday,
  Weekday.Saturday,
];

export interface NotificationStatus {
  native: boolean;
  display: PermissionState;
  /** null when the plugin exposes no API for checking exact alarms. */
  exactAlarm: PermissionState | null;
  hint: string | null;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** call an Android-only plugin API without letting it break the caller. */
async function tryCall<T>(call: () => Promise<T>): Promise<T | null> {
  try {
    return await call();
  } catch {
    return null;
  }
}

type Notifier = (title: string, body: string) => void;
let webNotifier: Notifier | null = null;

/** The app registers a toast so the web preview mode still "sees" the notifications. */
export function setWebNotifier(notifier: Notifier | null): void {
  webNotifier = notifier;
}

let channelReady = false;

async function ensureChannel(): Promise<void> {
  if (channelReady) return;
  await tryCall(() =>
    LocalNotifications.createChannel({
      id: CHANNEL_ID,
      name: CHANNEL_NAME,
      description: CHANNEL_DESCRIPTION,
      importance: 5,
      visibility: 1,
      vibration: true,
    }),
  );
  channelReady = true;
}

function hintFor(display: PermissionState, exactAlarm: PermissionState | null): string | null {
  if (display !== "granted") {
    return "Chưa cấp quyền thông báo — Kronium không thể báo thức khi chạy nền.";
  }
  if (exactAlarm === "denied") {
    return "Báo thức đúng phút cần quyền 'Alarms & reminders'. Bấm 'Mở cài đặt báo thức chính xác'.";
  }
  return null;
}

export async function readStatus(): Promise<NotificationStatus> {
  if (!isNative) {
    return {
      native: false,
      display: "prompt",
      exactAlarm: null,
      hint: "Web preview: thông báo chỉ được mô phỏng bằng toast trên màn hình.",
    };
  }
  const permissions = await tryCall(() => LocalNotifications.checkPermissions());
  const settings = await tryCall(() => LocalNotifications.checkExactNotificationSetting());
  const display = permissions?.display ?? "prompt";
  const exactAlarm = settings?.exact_alarm ?? null;
  return { native: true, display, exactAlarm, hint: hintFor(display, exactAlarm) };
}

export async function ensurePermissions(): Promise<NotificationStatus> {
  if (!isNative) return readStatus();
  const current = await tryCall(() => LocalNotifications.checkPermissions());
  if (!current || current.display !== "granted") {
    await tryCall(() => LocalNotifications.requestPermissions());
  }
  return readStatus();
}

function bodyFor(item: ScheduleItem, jsDay: number): string {
  const note = item.note.trim() === "" ? "" : ` · ${item.note.trim()}`;
  const group = item.group.trim() === "" ? "" : ` [${item.group.trim()}]`;
  return `${item.startTime} - ${item.endTime} · ${dayLabel(jsDay)}${group}${note}`;
}

/** Every (enabled item x one weekday) becomes a single weekly-repeating notification. */
export function buildScheduledNotifications(items: ScheduleItem[]): LocalNotificationSchema[] {
  const scheduled: LocalNotificationSchema[] = [];
  for (const item of items) {
    if (!item.enabled || !isValidTime(item.startTime)) continue;
    for (const jsDay of item.daysOfWeek) {
      if (jsDay < 0 || jsDay > 6) continue;
      const slot = computeFireSlot(item, jsDay);
      scheduled.push({
        id: notificationId(item.slotNumber, jsDay),
        title: item.title,
        body: bodyFor(item, jsDay),
        channelId: CHANNEL_ID,
        schedule: {
          on: { weekday: WEEKDAY_BY_JS_DAY[slot.adjustedJsDay], hour: slot.hour, minute: slot.minute },
          repeats: true,
          allowWhileIdle: true,
        },
      });
    }
  }
  return scheduled;
}

/**
 * Cancel the previous alerts, then schedule again against the current plan.
 * Only ids >= 1000 are cancelled so the test button's id 999 is never dropped mid-flight.
 * Returns a reminder for the user, or null when everything is fine.
 */
async function rewriteAlerts(items: ScheduleItem[]): Promise<string | null> {
  if (!isNative) return null;
  try {
    await ensureChannel();
    const pending = await LocalNotifications.getPending();
    const stale = pending.notifications
      .filter((entry) => entry.id >= SCHEDULED_ID_BASE)
      .map((entry) => ({ id: entry.id }));
    if (stale.length > 0) {
      await LocalNotifications.cancel({ notifications: stale });
    }
    const scheduled = buildScheduledNotifications(items);
    if (scheduled.length === 0) return null;
    const result = await LocalNotifications.schedule({ notifications: scheduled });
    return result.warning
      ? `Báo thức có thể chạy trễ: ${result.warning.message}`
      : null;
  } catch (error) {
    return `Không đồng bộ được báo thức: ${messageOf(error)}`;
  }
}

/**
 * A schedule edit rewrites shared state: the sync reads the pending alarms, cancels them, then re-schedules from
 * the list it was handed. Two of those overlapping let the older list become the last writer, so the guard keeps a
 * sync alone while it runs and drops one that was overtaken before its turn.
 */
export const syncNotifications = createSyncGuard(rewriteAlerts);

export async function testNotification(): Promise<string | null> {
  const title = "Kronium đã sẵn sàng";
  const body = "Đây là thông báo thử — đúng giờ là báo kiểu này.";

  if (!isNative) {
    window.setTimeout(() => webNotifier?.(`${title} (mô phỏng)`, body), TEST_DELAY_MS);
    return "Web preview: toast mô phỏng sẽ hiện sau 5 giây.";
  }

  try {
    await ensureChannel();
    await LocalNotifications.schedule({
      notifications: [
        {
          id: TEST_NOTIFICATION_ID,
          title,
          body,
          channelId: CHANNEL_ID,
          schedule: { at: new Date(Date.now() + TEST_DELAY_MS), allowWhileIdle: true },
        },
      ],
    });
    return "Đã đặt thông báo sau 5 giây. Khoá màn hình để kiểm tra.";
  } catch (error) {
    return `Không đặt được thông báo thử: ${messageOf(error)}`;
  }
}

export async function openExactAlarmSettings(): Promise<string | null> {
  if (!isNative) return "Không mở được màn hình cài đặt ở chế độ web preview.";
  const result = await tryCall(() => LocalNotifications.changeExactNotificationSetting());
  if (!result) return "Plugin trên máy này không có màn hình cài đặt báo thức chính xác.";
  return result.exact_alarm === "granted"
    ? "Đã cấp quyền báo thức chính xác."
    : "Vẫn chưa bật được quyền báo thức chính xác.";
}

/**
 * Pomodoro's own id. It sits below SCHEDULED_ID_BASE so `syncNotifications` never sweeps it away,
 * and it differs from TEST_NOTIFICATION_ID (999) so the test button cannot step on a running session.
 */
export const POMODORO_NOTIFICATION_ID = 950;

function focusAlertText(session: PomodoroSession): { title: string; body: string } {
  return session.phase === "work"
    ? { title: "Hết phiên tập trung", body: "Đứng dậy nghỉ một lát, uống nước." }
    : { title: "Xong giờ nghỉ", body: "Sẵn sàng cho phiên tập trung tiếp theo." };
}

let focusWebTimer: number | null = null;

/** Arm a one-shot alert for the end of a work or break phase; it still fires when the app is closed. */
export async function scheduleFocusAlert(session: PomodoroSession): Promise<string | null> {
  if (session.endsAt === null) return cancelFocusAlert();
  const { title, body } = focusAlertText(session);

  if (!isNative) {
    if (focusWebTimer !== null) window.clearTimeout(focusWebTimer);
    const delay = Math.max(0, session.endsAt - Date.now());
    focusWebTimer = window.setTimeout(() => {
      focusWebTimer = null;
      webNotifier?.(`${title} (mô phỏng)`, body);
    }, delay);
    return null;
  }

  try {
    await ensureChannel();
    await tryCall(() =>
      LocalNotifications.cancel({ notifications: [{ id: POMODORO_NOTIFICATION_ID }] }),
    );
    const result = await LocalNotifications.schedule({
      notifications: [
        {
          id: POMODORO_NOTIFICATION_ID,
          title,
          body,
          channelId: CHANNEL_ID,
          schedule: { at: new Date(session.endsAt), allowWhileIdle: true },
        },
      ],
    });
    return result.warning ? `Báo pomodoro có thể chạy trễ: ${result.warning.message}` : null;
  } catch (error) {
    return `Không đặt được báo pomodoro: ${messageOf(error)}`;
  }
}

export async function cancelFocusAlert(): Promise<string | null> {
  if (focusWebTimer !== null) {
    window.clearTimeout(focusWebTimer);
    focusWebTimer = null;
  }
  if (!isNative) return null;
  await tryCall(() => LocalNotifications.cancel({ notifications: [{ id: POMODORO_NOTIFICATION_ID }] }));
  return null;
}
