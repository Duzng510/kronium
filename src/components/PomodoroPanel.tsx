import type { PomodoroRecord } from "../types";
import {
  PHASE_LABELS,
  PRESET_MINUTES,
  SESSIONS_BEFORE_LONG_BREAK,
  clockText,
  dayKey,
  isPaused,
  remainingMs,
  statFor,
} from "../pomodoro";
import { CloseIcon, PauseIcon, PlayIcon, StopIcon, CheckIcon, TimerIcon } from "./icons";

interface Props {
  record: PomodoroRecord;
  now: Date;
  presetMinutes: number;
  onPreset: (minutes: number) => void;
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onComplete: () => void;
  onStop: () => void;
  onClose: () => void;
}

const RADIUS = 88;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

const PHASE_TONE: Record<string, { ring: string; text: string }> = {
  work: { ring: "stroke-c0", text: "text-c0" },
  short: { ring: "stroke-c3", text: "text-c3" },
  long: { ring: "stroke-c1", text: "text-c1" },
};

export function PomodoroPanel({
  record,
  now,
  presetMinutes,
  onPreset,
  onStart,
  onPause,
  onResume,
  onComplete,
  onStop,
  onClose,
}: Props) {
  const stamp = now.getTime();
  const session = record.session;
  const phase = session?.phase ?? "idle";
  const tone = PHASE_TONE[phase] ?? PHASE_TONE.work;
  const leftMs = session ? remainingMs(session, stamp) : presetMinutes * 60_000;
  const totalMs = (session?.lengthMinutes ?? presetMinutes) * 60_000;
  const percent = totalMs > 0 ? ((totalMs - leftMs) / totalMs) * 100 : 0;
  const paused = session ? isPaused(session) : false;
  const today = statFor(record, now);

  const week = Array.from({ length: 7 }, (_, offset) => {
    const day = new Date(now);
    day.setDate(day.getDate() - (6 - offset));
    const stat = record.days[dayKey(day)] ?? { sessions: 0, minutes: 0 };
    return { key: dayKey(day), label: day.getDate() === now.getDate() ? "nay" : String(day.getDate()), ...stat };
  });
  const weekMax = Math.max(1, ...week.map((entry) => entry.minutes));

  return (
    <div className="animate-fade-in fixed inset-0 z-50 flex flex-col bg-ground">
      <header className="pt-safe flex shrink-0 items-center gap-3 border-b border-line px-4 py-3">
        <TimerIcon className="h-5 w-5 text-muted" />
        <h2 className="text-base font-semibold">Pomodoro</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng màn pomodoro"
          className="ml-auto flex h-11 w-11 items-center justify-center rounded-full border border-line text-muted active:bg-raised"
        >
          <CloseIcon />
        </button>
      </header>

      <div className="mx-auto flex w-full max-w-md flex-1 flex-col items-center gap-6 overflow-y-auto px-5 py-6">
        <div className="relative h-60 w-60">
          <svg viewBox="0 0 200 200" className="h-60 w-60 -rotate-90" aria-hidden="true">
            <circle cx="100" cy="100" r={RADIUS} fill="none" strokeWidth="10" className="stroke-raised" />
            <circle
              cx="100"
              cy="100"
              r={RADIUS}
              fill="none"
              strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={CIRCUMFERENCE}
              strokeDashoffset={CIRCUMFERENCE * (1 - Math.min(100, Math.max(0, percent)) / 100)}
              className={tone.ring}
              style={{ transition: "stroke-dashoffset 900ms linear" }}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className={`text-xs font-semibold uppercase tracking-[0.18em] ${tone.text}`}>
              {session ? PHASE_LABELS[session.phase] : "Sẵn sàng"}
            </span>
            <span className="mt-1 text-5xl font-semibold tabular-nums">{clockText(leftMs)}</span>
            <span className="mt-1 text-xs text-muted">
              {session
                ? `phiên ${Math.min(record.cycle + (session.phase === "work" ? 1 : 0), SESSIONS_BEFORE_LONG_BREAK)}/${SESSIONS_BEFORE_LONG_BREAK}`
                : `${presetMinutes} phút tập trung`}
            </span>
          </div>
        </div>

        {!session && (
          <div role="group" aria-label="Độ dài phiên" className="flex gap-2">
            {PRESET_MINUTES.map((minutes) => (
              <button
                key={minutes}
                type="button"
                aria-pressed={minutes === presetMinutes}
                onClick={() => {
                  onPreset(minutes);
                }}
                className={`min-h-11 flex-1 rounded-2xl border text-sm font-semibold transition-colors ${
                  minutes === presetMinutes
                    ? "border-accent bg-accent/15 text-accent"
                    : "border-line bg-raised text-muted"
                }`}
              >
                {minutes} phút
              </button>
            ))}
          </div>
        )}

        <div className="flex w-full flex-col gap-3">
          {!session && (
            <button
              type="button"
              onClick={onStart}
              className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-accent text-base font-semibold text-accent-ink active:scale-[0.99]"
            >
              <PlayIcon className="h-5 w-5" />
              Bắt đầu tập trung
            </button>
          )}

          {session && paused && (
            <button
              type="button"
              onClick={onResume}
              className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-accent text-base font-semibold text-accent-ink active:scale-[0.99]"
            >
              <PlayIcon className="h-5 w-5" />
              Tiếp tục
            </button>
          )}

          {session && !paused && (
            <div className="flex gap-3">
              <button
                type="button"
                onClick={onPause}
                className="flex min-h-14 flex-1 items-center justify-center gap-2 rounded-2xl border border-line bg-raised text-sm font-semibold active:bg-line"
              >
                <PauseIcon className="h-5 w-5" />
                Tạm dừng
              </button>
              {session.phase === "work" && (
                <button
                  type="button"
                  onClick={onComplete}
                  className="flex min-h-14 flex-1 items-center justify-center gap-2 rounded-2xl border border-line bg-raised text-sm font-semibold active:bg-line"
                >
                  <CheckIcon className="h-5 w-5" />
                  Hoàn tất sớm
                </button>
              )}
            </div>
          )}

          {session && (
            <button
              type="button"
              onClick={onStop}
              className="flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl border border-line text-sm font-medium text-danger active:bg-raised"
            >
              <StopIcon className="h-4 w-4" />
              Dừng phiên
            </button>
          )}
        </div>

        <section className="w-full rounded-3xl border border-line bg-surface p-4">
          <header className="flex items-baseline gap-2 text-xs font-semibold uppercase tracking-wide text-muted">
            Hôm nay
            <span className="ml-auto normal-case tracking-normal text-sm text-ink tabular-nums">
              {today.sessions} phiên · {today.minutes} phút
            </span>
          </header>
          <div className="mt-4 flex items-end gap-2" aria-hidden="true">
            {week.map((entry) => (
              <div key={entry.key} className="flex flex-1 flex-col items-center gap-1.5">
                <div className="flex h-20 w-full items-end rounded-lg bg-raised">
                  <div
                    className="w-full rounded-lg bg-c0/70"
                    style={{ height: `${Math.max(4, (entry.minutes / weekMax) * 100)}%` }}
                  />
                </div>
                <span className="text-[10px] text-muted tabular-nums">{entry.label}</span>
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs text-muted">
            Tự động nối sang giờ nghỉ khi hết phiên, báo cả khi app bị đóng. Số liệu giữ 60 ngày.
          </p>
        </section>
      </div>
    </div>
  );
}
