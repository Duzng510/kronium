import { describe, expect, it } from "vitest";
import {
  DAY_LABELS,
  MAX_SLOT_NUMBER,
  SCHEDULED_ID_BASE,
  TEST_NOTIFICATION_ID,
  computeFireSlot,
  countdownText,
  dayLabel,
  dayRangeLabel,
  endsAfterStart,
  formatClock,
  isValidTime,
  listOccurrences,
  notificationId,
  parseTime,
  pickNext,
  pickOngoing,
  relativeDayLabel,
  reminderLabel,
  startOfDay,
  toMinutes,
} from "./time";
import type { ScheduleItem } from "./types";

function item(over: Partial<ScheduleItem> = {}): ScheduleItem {
  return {
    id: "i1",
    slotNumber: 1,
    title: "Học Tiếng Anh",
    daysOfWeek: [1, 3, 5],
    startTime: "19:30",
    endTime: "20:30",
    remindBeforeMinutes: 10,
    note: "",
    enabled: true,
    colorId: 0,
    group: "",
    ...over,
  };
}

describe("isValidTime / parseTime / toMinutes", () => {
  const accepted = ["00:00", "09:05", "23:59"];
  const rejected = ["", "24:00", "9:00", "09:60", "09-00", "0900", "09:0a"];
  it("pins the HH:mm grammar, including the 23:59 boundary", () => {
    expect(accepted.filter(isValidTime)).toEqual(accepted);
    expect(rejected.filter(isValidTime)).toEqual([]);
  });
  it("reports NaN instead of a wrong minute count", () => {
    expect(toMinutes("09:30")).toBe(570);
    expect(toMinutes("9:30")).toBe(Number.NaN);
    expect(parseTime("00:00")).toEqual({ hour: 0, minute: 0 });
  });
});

describe("endsAfterStart", () => {
  it("keeps an overnight bloc illegal, which is what the form enforces too", () => {
    expect(endsAfterStart("08:00", "09:00")).toBe(true);
    expect(endsAfterStart("09:00", "09:00")).toBe(false);
    expect(endsAfterStart("23:00", "00:30")).toBe(false);
    expect(endsAfterStart("08:00", "nope")).toBe(false);
    expect(endsAfterStart("nope", "08:00")).toBe(false);
  });
});

describe("dayLabel", () => {
  it("folds out-of-range days instead of reading undefined", () => {
    expect(DAY_LABELS).toHaveLength(7);
    expect(dayLabel(0)).toBe("CN");
    expect(dayLabel(6)).toBe("T7");
    expect(dayLabel(7)).toBe("CN");
    expect(dayLabel(-1)).toBe("T7");
  });
});

describe("relativeDayLabel", () => {
  it("says today and tomorrow, then uses the same short day names as the week chips", () => {
    const thursday = new Date(2026, 11, 24);

    expect(relativeDayLabel(thursday, thursday)).toBe("Hôm nay");
    expect(relativeDayLabel(new Date(2026, 11, 25), thursday)).toBe("Ngày mai");
    expect(relativeDayLabel(new Date(2026, 11, 27), thursday)).toBe("CN");
    expect(relativeDayLabel(new Date(2026, 11, 29), thursday)).toBe("T3");
  });
});

// The alarm-id formula is the invariant README Data promises and the Android side depends on; a slotNumber
// that drifts silently moves a user's alert to a different weekday.
describe("notificationId", () => {
  it("is 1000 + slotNumber * 10 + jsDay and unique per (slot, day)", () => {
    expect(notificationId(1, 0)).toBe(SCHEDULED_ID_BASE + 10);
    const ids = new Set<number>();
    for (let slot = 1; slot <= 40; slot += 1) for (let day = 0; day < 7; day += 1) ids.add(notificationId(slot, day));
    expect(ids.size).toBe(280);
    expect(Math.min(...ids)).toBeGreaterThan(TEST_NOTIFICATION_ID);
  });
  it("refuses the slot numbers that would overflow a 32-bit id", () => {
    expect(notificationId(MAX_SLOT_NUMBER, 6)).toBe(2_147_483_646);
    expect(() => notificationId(MAX_SLOT_NUMBER + 1, 0)).toThrow(RangeError);
    expect(() => notificationId(-100, 0)).toThrow(RangeError);
  });
});

describe("computeFireSlot", () => {
  it("folds a reminder that crosses midnight back to 23:55 the day before", () => {
    const slot = computeFireSlot({ startTime: "00:05", remindBeforeMinutes: 10 }, 1);
    expect(slot).toMatchObject({ hour: 23, minute: 55, adjustedJsDay: 0, weekday: 1, crossedMidnight: true });
  });
  it("keeps Sunday as weekday 1, which is Capacitor's convention, not JS's", () => {
    expect(computeFireSlot({ startTime: "08:00", remindBeforeMinutes: 0 }, 0).weekday).toBe(1);
    expect(computeFireSlot({ startTime: "08:00", remindBeforeMinutes: 0 }, 6).weekday).toBe(7);
  });
  it("clamps an absurd lead to 1439, which lands one minute before the start on the day before", () => {
    const slot = computeFireSlot({ startTime: "08:00", remindBeforeMinutes: 2000 }, 3);
    expect(slot).toMatchObject({ hour: 8, minute: 1, adjustedJsDay: 2, crossedMidnight: true });
  });
});

describe("dayRangeLabel", () => {
  it("collapses runs, folds the weekend, and keeps singles separate", () => {
    expect(dayRangeLabel([1, 2, 3, 4, 5])).toBe("T2–T6");
    expect(dayRangeLabel([6, 0])).toBe("T7–CN");
    expect(dayRangeLabel([5, 6, 0])).toBe("T6–CN");
    expect(dayRangeLabel([1, 3, 5])).toBe("T2 T4 T6");
    expect(dayRangeLabel([3])).toBe("T4");
    expect(dayRangeLabel([0, 1, 2, 3, 4, 5, 6])).toBe("Mỗi ngày");
    expect(dayRangeLabel([])).toBe("Chưa chọn ngày");
  });
});

describe("reminderLabel", () => {
  it("reads the zero-minute case as the Vietnamese label README quotes", () => {
    expect(reminderLabel(0)).toBe("Đúng giờ");
    expect(reminderLabel(45)).toBe("45 phút trước");
    expect(reminderLabel(60)).toBe("1 giờ trước");
    expect(reminderLabel(90)).toBe("1 giờ 30 phút trước");
  });
});

describe("countdownText", () => {
  it("never prints a negative or a fractional second", () => {
    expect(countdownText(-5000)).toBe("0 giây");
    expect(countdownText(65_000)).toBe("1 phút 05 giây");
    expect(countdownText(3_900_000)).toBe("1 giờ 5 phút");
    expect(countdownText(90_000_000)).toBe("1 ngày 1 giờ");
  });
});

describe("occurrence lookup", () => {
  const now = new Date(2026, 11, 24, 10, 0, 0);
  it("lists only enabled-day matches and orders them by start", () => {
    const list = listOccurrences([item({ daysOfWeek: [3] }), item({ id: "i2", daysOfWeek: [1] })], now, 7);
    expect(list).toHaveLength(2);
    expect(list[0].item.id).toBe("i2");
    expect(list[0].start.getDay()).toBe(1);
    expect(list[1].start.getDay()).toBe(3);
  });
  it("treats [start, end) so the end minute belongs to the next occurrence", () => {
    const atEnd = new Date(2026, 11, 24, 20, 30, 0);
    expect(pickOngoing(listOccurrences([item()], atEnd), atEnd)).toBeNull();
    expect(pickNext(listOccurrences([item()], atEnd), atEnd)).not.toBeNull();
  });
  it("drops an item whose time cannot be parsed", () => {
    expect(listOccurrences([item({ startTime: "next tuesday" })], now, 7)).toEqual([]);
  });
});

describe("startOfDay", () => {
  it("does not mutate the date it was handed", () => {
    const source = new Date(2026, 11, 24, 17, 45, 30);
    expect(startOfDay(source).getTime()).toBe(new Date(2026, 11, 24, 0, 0, 0, 0).getTime());
    expect(source.getHours()).toBe(17);
  });
});

describe("formatClock", () => {
  it("pads single digits so the header does not jitter", () => {
    expect(formatClock(new Date(2026, 11, 24, 9, 5))).toBe("09:05");
    expect(formatClock(new Date(2026, 11, 24, 23, 59))).toBe("23:59");
  });
});
