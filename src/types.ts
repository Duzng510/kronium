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
}

export interface ToastMessage {
  id: string;
  title: string;
  body: string;
}
