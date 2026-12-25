export interface ScheduleItem {
  id: string;
  /** Auto-incrementing, unique number — the base for generating the 32-bit notification ID. */
  slotNumber: number;
  title: string;
  /** 0 = Sunday, 1 = Monday ... 6 = Saturday (`Date.getDay()` convention). */
  daysOfWeek: number[];
  /** "HH:mm" — start time. */
  startTime: string;
  /** "HH:mm" — end time, always greater than startTime. */
  endTime: string;
  /** 0..1439 — 0 means alert exactly at the start time. */
  remindBeforeMinutes: number;
  note: string;
  enabled: boolean;
  /** 0..7 — index into `ITEM_COLORS`; never a free-form hex. */
  colorId: number;
  /** Free-form group label, up to 24 characters, empty = unclassified. */
  group: string;
}

export interface ToastMessage {
  id: string;
  title: string;
  body: string;
}

/** A side note — free text with no link to a schedule item. `text` is never blank once stored. */
export interface Note {
  id: string;
  text: string;
  /** epoch ms; `updatedAt` is never earlier than this. */
  createdAt: number;
  updatedAt: number;
  pinned: boolean;
}

/**
 * `corrupt` means a key held bytes this build could not read: nothing was written and auto-save stays halted.
 * It is never folded into `current`, because an unreadable schedule is not an empty one.
 */
export type LoadOrigin = "current" | "migrated" | "seeded" | "corrupt";

export type PomodoroPhase = "work" | "short" | "long";

export interface PomodoroSession {
  phase: PomodoroPhase;
  /** Length of the phase in minutes. */
  lengthMinutes: number;
  /** The work-session preset the user chose, so the next phase can be chained after the break. */
  presetMinutes: number;
  /** epoch ms at which the running phase ends; null while paused. */
  endsAt: number | null;
  /** ms left while paused; null while running. */
  pausedRemainingMs: number | null;
}

export interface PomodoroDayStat {
  sessions: number;
  minutes: number;
}

export interface PomodoroRecord {
  session: PomodoroSession | null;
  /** Number of consecutive completed work sessions (0..3) — the long break triggers on the 4th. */
  cycle: number;
  /** The most recent work-session length the user chose, constrained by `PRESET_MINUTES`. */
  presetMinutes: number;
  /** Machine-local "YYYY-MM-DD" key -> daily rollup. */
  days: Record<string, PomodoroDayStat>;
}

/**
 * The pomodoro block an exported file or a cloud snapshot may hold. `session` is deliberately absent: `endsAt` is
 * an absolute epoch-ms stamp, so replaying another device's value makes `rollForward` credit a phase that never
 * ran and fire the pomodoro alert at a time nobody asked for.
 */
export interface PomodoroBlob {
  cycle: number;
  presetMinutes: number;
  days: Record<string, PomodoroDayStat>;
}
