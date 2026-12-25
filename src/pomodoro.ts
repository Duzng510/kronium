import type { PomodoroBlob, PomodoroDayStat, PomodoroPhase, PomodoroRecord, PomodoroSession } from "./types";

export const POMODORO_KEY = "kronium:v1:pomodoro";

export const PRESET_MINUTES = [15, 25, 50] as const;
export const DEFAULT_PRESET_MINUTES = 25;
export const SHORT_BREAK_MINUTES = 5;
export const LONG_BREAK_MINUTES = 15;
export const SESSIONS_BEFORE_LONG_BREAK = 4;
export const STAT_RETENTION_DAYS = 60;

const MINUTE_MS = 60_000;
const PHASES: readonly PomodoroPhase[] = ["work", "short", "long"];

export const PHASE_LABELS: Record<PomodoroPhase, string> = {
  work: "Tập trung",
  short: "Nghỉ ngắn",
  long: "Nghỉ dài",
};

export function emptyRecord(): PomodoroRecord {
  return { session: null, cycle: 0, presetMinutes: DEFAULT_PRESET_MINUTES, days: {} };
}

/** Day key in machine-local time, not UTC, because the stats count "the user's day". */
export function dayKey(value: Date): string {
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return `${value.getFullYear()}-${month}-${day}`;
}

export function clampPreset(value: unknown): number {
  const parsed = typeof value === "number" ? Math.trunc(value) : Number.NaN;
  return (PRESET_MINUTES as readonly number[]).includes(parsed)
    ? parsed
    : DEFAULT_PRESET_MINUTES;
}

export function remainingMs(session: PomodoroSession, nowMs: number): number {
  if (session.endsAt !== null) return Math.max(0, session.endsAt - nowMs);
  return Math.max(0, session.pausedRemainingMs ?? 0);
}

export function isPaused(session: PomodoroSession): boolean {
  return session.endsAt === null;
}

/** mm:ss, rounded up so the last second does not show 0:00 earlier than reality. */
export function clockText(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

export function breakMinutesFor(cycleAfterWork: number): number {
  return cycleAfterWork % SESSIONS_BEFORE_LONG_BREAK === 0 ? LONG_BREAK_MINUTES : SHORT_BREAK_MINUTES;
}

export function startWork(presetMinutes: number, nowMs: number): PomodoroSession {
  const length = clampPreset(presetMinutes);
  return {
    phase: "work",
    lengthMinutes: length,
    presetMinutes: length,
    endsAt: nowMs + length * MINUTE_MS,
    pausedRemainingMs: null,
  };
}

function makeBreak(lengthMinutes: number, presetMinutes: number, startsAtMs: number): PomodoroSession {
  return {
    phase: lengthMinutes === LONG_BREAK_MINUTES ? "long" : "short",
    lengthMinutes,
    presetMinutes,
    endsAt: startsAtMs + lengthMinutes * MINUTE_MS,
    pausedRemainingMs: null,
  };
}

export function pauseSession(session: PomodoroSession, nowMs: number): PomodoroSession {
  return { ...session, endsAt: null, pausedRemainingMs: remainingMs(session, nowMs) };
}

export function resumeSession(session: PomodoroSession, nowMs: number): PomodoroSession {
  const left = session.pausedRemainingMs ?? remainingMs(session, nowMs);
  return { ...session, endsAt: nowMs + left, pausedRemainingMs: null };
}

function addStat(days: Record<string, PomodoroDayStat>, stampMs: number, minutes: number): Record<string, PomodoroDayStat> {
  const key = dayKey(new Date(stampMs));
  const previous = days[key] ?? { sessions: 0, minutes: 0 };
  return { ...days, [key]: { sessions: previous.sessions + 1, minutes: previous.minutes + minutes } };
}

export interface RollResult {
  record: PomodoroRecord;
  /** Work sessions credited by this run (0 when nothing changed phase). */
  committed: number;
  /** true when a break phase just ended and the machine returned to the idle state. */
  breakFinished: boolean;
}

/**
 * Bring the state in line with the wall clock. Runs on every app open and every tick:
 * an expired session is credited and rolls on into its break phase, even after the app sat
 * closed for two hours.
 */
export function rollForward(input: PomodoroRecord, nowMs: number): RollResult {
  let record: PomodoroRecord = { ...input, days: { ...input.days } };
  let committed = 0;
  let breakFinished = false;

  for (let guard = 0; guard < SESSIONS_BEFORE_LONG_BREAK && record.session; guard += 1) {
    const session = record.session;
    const endedAt = session.endsAt;
    if (endedAt === null || nowMs < endedAt) break;

    if (session.phase === "work") {
      committed += 1;
      const cycle = record.cycle + 1;
      record = {
        ...record,
        cycle,
        days: addStat(record.days, endedAt, session.lengthMinutes),
        session: makeBreak(breakMinutesFor(cycle), session.presetMinutes, endedAt),
      };
      continue;
    }

    record = {
      ...record,
      cycle: session.phase === "long" ? 0 : record.cycle,
      session: null,
    };
    breakFinished = true;
  }

  return { record, committed, breakFinished };
}

export interface CompleteResult extends RollResult {
  /** A work session cut short, credited by the minutes actually run. */
  early: boolean;
}

/** "Hoàn tất sớm": credit the minutes actually run, then move into the break phase. */
export function completeNow(input: PomodoroRecord, nowMs: number): CompleteResult {
  const session = input.session;
  if (!session || session.phase !== "work") {
    const rolled = rollForward(input, nowMs);
    return { ...rolled, early: false };
  }

  const leftMs = remainingMs(session, nowMs);
  const elapsedMinutes = Math.max(0, Math.round((session.lengthMinutes * MINUTE_MS - leftMs) / MINUTE_MS));
  const cycle = input.cycle + 1;
  const record: PomodoroRecord = {
    ...input,
    cycle,
    days: addStat({ ...input.days }, nowMs, elapsedMinutes),
    session: makeBreak(breakMinutesFor(cycle), session.presetMinutes, nowMs),
  };
  const rolled = rollForward(record, nowMs);
  return {
    record: rolled.record,
    committed: rolled.committed + 1,
    breakFinished: rolled.breakFinished,
    early: true,
  };
}

export function abandonSession(input: PomodoroRecord): PomodoroRecord {
  return { ...input, session: null };
}

export function statFor(record: PomodoroRecord, value: Date): PomodoroDayStat {
  return record.days[dayKey(value)] ?? { sessions: 0, minutes: 0 };
}

/** "YYYY-MM-DD" strings sort lexicographically, so old days are pruned by that same order. */
export function pruneDays(days: Record<string, PomodoroDayStat>, now: Date): Record<string, PomodoroDayStat> {
  const cutoff = new Date(now);
  cutoff.setDate(cutoff.getDate() - (STAT_RETENTION_DAYS - 1));
  const cutoffKey = dayKey(cutoff);
  const kept: Record<string, PomodoroDayStat> = {};
  for (const [key, value] of Object.entries(days)) {
    if (key >= cutoffKey) kept[key] = value;
  }
  return kept;
}

function readSession(value: unknown): PomodoroSession | null {
  if (typeof value !== "object" || value === null) return null;
  const raw = value as Record<string, unknown>;
  const phase = PHASES.includes(raw.phase as PomodoroPhase) ? (raw.phase as PomodoroPhase) : null;
  const length = typeof raw.lengthMinutes === "number" ? Math.trunc(raw.lengthMinutes) : 0;
  if (!phase || length <= 0 || length > 24 * 60) return null;
  const endsAt = typeof raw.endsAt === "number" && Number.isFinite(raw.endsAt) ? raw.endsAt : null;
  const paused = typeof raw.pausedRemainingMs === "number" && raw.pausedRemainingMs >= 0 ? raw.pausedRemainingMs : null;
  if (endsAt === null && paused === null) return null;
  return {
    phase,
    lengthMinutes: length,
    presetMinutes: clampPreset(raw.presetMinutes),
    endsAt,
    pausedRemainingMs: paused,
  };
}

/**
 * The daily rollup read out of untrusted bytes. One implementation serves both doors — stored JSON on this device
 * and a blob that came from another machine or the cloud — so a restored file can never land on the device with a
 * shape `loadRecord` itself would have rejected.
 */
function dayStatsFrom(raw: unknown): Record<string, PomodoroDayStat> {
  if (typeof raw !== "object" || raw === null) return {};
  const days: Record<string, PomodoroDayStat> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || typeof value !== "object" || value === null) continue;
    const stat = value as Record<string, unknown>;
    const sessions = typeof stat.sessions === "number" ? Math.max(0, Math.trunc(stat.sessions)) : 0;
    const minutes = typeof stat.minutes === "number" ? Math.max(0, Math.trunc(stat.minutes)) : 0;
    if (sessions > 0 || minutes > 0) days[key] = { sessions, minutes };
  }
  return days;
}

function cycleFrom(raw: unknown): number {
  const cycle = typeof raw === "number" ? Math.trunc(raw) : 0;
  return cycle < 0 ? 0 : cycle % SESSIONS_BEFORE_LONG_BREAK;
}

/** The only writer of the blob's `pomodoro` block: three fields, and never a fourth. */
export function pomodoroForBlob(record: PomodoroRecord | null): PomodoroBlob | null {
  if (record === null) return null;
  return { cycle: record.cycle, presetMinutes: record.presetMinutes, days: { ...record.days } };
}

/**
 * Read the blob's `pomodoro` block back. `null` means the block said nothing the schema can use, which the caller
 * treats as "leave the device alone" — the same rule `notes` follows.
 */
export function pomodoroFromBlob(raw: unknown): PomodoroBlob | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const block = raw as Record<string, unknown>;
  if (block.cycle === undefined && block.presetMinutes === undefined && block.days === undefined) return null;
  return {
    cycle: cycleFrom(block.cycle),
    presetMinutes: clampPreset(block.presetMinutes),
    days: dayStatsFrom(block.days),
  };
}

export function parseRecord(input: string | null): PomodoroRecord {
  if (!input) return emptyRecord();
  try {
    const parsed: unknown = JSON.parse(input);
    if (typeof parsed !== "object" || parsed === null) return emptyRecord();
    const raw = parsed as Record<string, unknown>;
    return {
      session: readSession(raw.session),
      cycle: cycleFrom(raw.cycle),
      presetMinutes: clampPreset(raw.presetMinutes),
      days: dayStatsFrom(raw.days),
    };
  } catch {
    return emptyRecord();
  }
}

export function loadRecord(): PomodoroRecord {
  try {
    return parseRecord(localStorage.getItem(POMODORO_KEY));
  } catch {
    return emptyRecord();
  }
}

export function saveRecord(record: PomodoroRecord): void {
  try {
    const pruned = { ...record, days: pruneDays(record.days, new Date()) };
    localStorage.setItem(POMODORO_KEY, JSON.stringify(pruned));
  } catch {
    // If nothing can be stored, pomodoro still runs for the current session.
  }
}
