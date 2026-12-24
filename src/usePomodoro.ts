import { useEffect, useState } from "react";
import type { PomodoroRecord } from "./types";
import {
  abandonSession,
  clampPreset,
  completeNow,
  loadRecord,
  pauseSession,
  resumeSession,
  rollForward,
  saveRecord,
  startWork,
} from "./pomodoro";
import { cancelFocusAlert, scheduleFocusAlert } from "./notifications";

export interface PomodoroApi {
  pomodoro: PomodoroRecord;
  setPreset: (minutes: number) => void;
  startFocus: (minutes: number) => void;
  pauseFocus: () => void;
  resumeFocus: () => void;
  completeFocus: () => void;
  stopFocus: () => void;
}

/** The running timer: its record, the wall-clock roll-forward, persistence, its own alert and its controls. */
export function usePomodoro(now: Date, pushToast: (title: string, body: string) => void): PomodoroApi {
  const [pomodoro, setPomodoro] = useState<PomodoroRecord>(() => loadRecord());

  // Pomodoro counts against the real wall clock: reopening the app two hours later still lands on the
  // right phase and the session is still written to the stats.
  useEffect(() => {
    const result = rollForward(pomodoro, now.getTime());
    if (result.record.session === pomodoro.session && !result.breakFinished) return;
    setPomodoro(result.record);
    if (result.committed > 0) {
      pushToast("Xong phiên tập trung", `Đã ghi nhận ${result.committed} phiên, tới giờ nghỉ.`);
    } else if (result.breakFinished) {
      pushToast("Hết giờ nghỉ", "Bắt đầu phiên mới khi bạn sẵn sàng.");
    }
  }, [now, pomodoro, pushToast]);

  useEffect(() => {
    saveRecord(pomodoro);
  }, [pomodoro]);

  // Every phase change (start / resume / break) re-arms the single alert that fires at endsAt.
  useEffect(() => {
    const session = pomodoro.session;
    if (!session || session.endsAt === null) {
      void cancelFocusAlert();
      return;
    }
    let ignored = false;
    void scheduleFocusAlert(session).then((hint) => {
      if (hint && !ignored) pushToast("Báo pomodoro", hint);
    });
    return () => {
      ignored = true;
    };
  }, [pomodoro.session, pushToast]);

  const setPreset = (minutes: number) =>
    setPomodoro((prev) => ({ ...prev, presetMinutes: clampPreset(minutes) }));

  const startFocus = (minutes: number) => {
    const preset = clampPreset(minutes);
    setPomodoro((prev) => ({ ...prev, presetMinutes: preset, session: startWork(preset, Date.now()) }));
  };

  const pauseFocus = () =>
    setPomodoro((prev) => (prev.session ? { ...prev, session: pauseSession(prev.session, Date.now()) } : prev));

  const resumeFocus = () =>
    setPomodoro((prev) => (prev.session ? { ...prev, session: resumeSession(prev.session, Date.now()) } : prev));

  const completeFocus = () => {
    const result = completeNow(pomodoro, Date.now());
    setPomodoro(result.record);
    pushToast(
      result.early ? "Đã ghi nhận phiên" : "Không có gì để hoàn tất",
      result.early
        ? "Phiên tập trung được tính, tới giờ nghỉ."
        : "Chỉ phiên tập trung đang chạy mới được ghi nhận sớm.",
    );
  };

  const stopFocus = () => {
    setPomodoro((prev) => abandonSession(prev));
    pushToast("Đã dừng pomodoro", "Phiên hiện tại không được tính vào thống kê.");
  };

  return { pomodoro, setPreset, startFocus, pauseFocus, resumeFocus, completeFocus, stopFocus };
}
