import { describe, expect, it } from "vitest";
import { breakMinutesFor, completeNow, dayKey, emptyRecord, startWork } from "./pomodoro";
import type { PomodoroRecord } from "./types";

const MINUTE = 60_000;
const T0 = 1_700_000_000_000;

function working(cycle = 0): PomodoroRecord {
  return { ...emptyRecord(), cycle, session: startWork(25, T0) };
}

describe("completeNow", () => {
  it("credits the minutes actually run and moves into the break", () => {
    const result = completeNow(working(), T0 + 10 * MINUTE);

    expect(result.early).toBe(true);
    expect(result.committed).toBe(1);
    expect(result.record.cycle).toBe(1);
    expect(result.record.session?.phase).toBe("short");
    expect(result.record.days[dayKey(new Date(T0 + 10 * MINUTE))]).toEqual({ sessions: 1, minutes: 10 });
  });

  it("takes the long break after every fourth session", () => {
    const result = completeNow(working(3), T0 + 5 * MINUTE);

    expect(breakMinutesFor(4)).toBe(15);
    expect(result.record.session?.phase).toBe("long");
  });

  it("leaves a running break untouched and reports nothing was completed", () => {
    const broke = completeNow(working(), T0 + 10 * MINUTE).record;
    const result = completeNow(broke, T0 + 11 * MINUTE);

    expect(result.early).toBe(false);
    expect(result.committed).toBe(0);
    expect(result.breakFinished).toBe(false);
    expect(result.record).toEqual(broke);
  });

  it("reports an idle record as nothing completed", () => {
    const result = completeNow(emptyRecord(), T0);

    expect(result.early).toBe(false);
    expect(result.committed).toBe(0);
    expect(result.record.session).toBeNull();
    expect(result.record.days).toEqual({});
  });
});
