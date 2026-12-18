export interface ScheduleItem {
  id: string;
  /** Số thứ tự tự tăng, duy nhất — dùng làm gốc sinh notification ID 32-bit. */
  slotNumber: number;
  title: string;
  /** 0 = Chủ nhật, 1 = Thứ hai ... 6 = Thứ bảy (chuẩn `Date.getDay()`). */
  daysOfWeek: number[];
  /** "HH:mm" — giờ bắt đầu. */
  startTime: string;
  /** "HH:mm" — giờ kết thúc, luôn lớn hơn startTime. */
  endTime: string;
  /** 0..1439 — 0 nghĩa là báo đúng giờ bắt đầu. */
  remindBeforeMinutes: number;
  note: string;
  enabled: boolean;
  /** 0..7 — index vào `ITEM_COLORS`; không bao giờ là hex tự do. */
  colorId: number;
  /** Nhãn nhóm tự do, tối đa 24 ký tự, rỗng = chưa phân loại. */
  group: string;
}

export interface ToastMessage {
  id: string;
  title: string;
  body: string;
}

export type LoadOrigin = "current" | "migrated" | "seeded";

export type PomodoroPhase = "work" | "short" | "long";

export interface PomodoroSession {
  phase: PomodoroPhase;
  /** Độ dài pha theo phút. */
  lengthMinutes: number;
  /** Preset phiên làm việc người dùng chọn, để nối pha sau khi nghỉ. */
  presetMinutes: number;
  /** epoch ms pha kết thúc khi đang chạy; null khi đang tạm dừng. */
  endsAt: number | null;
  /** ms còn lại khi tạm dừng; null khi đang chạy. */
  pausedRemainingMs: number | null;
}

export interface PomodoroDayStat {
  sessions: number;
  minutes: number;
}

export interface PomodoroRecord {
  session: PomodoroSession | null;
  /** Số phiên làm việc đã xong liền kề (0..3) — nghỉ dài kích hoạt ở phiên thứ 4. */
  cycle: number;
  /** Độ dài phiên làm việc người dùng chọn gần nhất, chỉ định bởi `PRESET_MINUTES`. */
  presetMinutes: number;
  /** Key "YYYY-MM-DD" giờ máy-local -> tổng kết ngày. */
  days: Record<string, PomodoroDayStat>;
}
