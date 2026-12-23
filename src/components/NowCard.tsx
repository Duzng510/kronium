import type { ScheduleItem } from "../types";
import {
  countdownText,
  dayLabel,
  formatClock,
  listOccurrences,
  pickNext,
  pickOngoing,
  relativeDayLabel,
} from "../time";
import { colorFor, groupColorFor } from "../theme";
import { BellIcon, PlayIcon } from "./icons";

interface Props {
  items: ScheduleItem[];
  now: Date;
  onFocus: (minutes: number) => void;
  focusPreset: number;
}

const RADIUS = 34;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

function ProgressRing({ percent, strokeClass }: { percent: number; strokeClass: string }) {
  const offset = CIRCUMFERENCE * (1 - Math.min(100, Math.max(0, percent)) / 100);
  return (
    <div className="relative h-16 w-16 shrink-0">
      <svg viewBox="0 0 80 80" className="h-16 w-16 -rotate-90" aria-hidden="true">
        <circle cx="40" cy="40" r={RADIUS} fill="none" strokeWidth="7" className="stroke-raised" />
        <circle
          cx="40"
          cy="40"
          r={RADIUS}
          fill="none"
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={offset}
          className={strokeClass}
          style={{ transition: "stroke-dashoffset 700ms ease-out" }}
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-sm font-semibold tabular-nums">
        {Math.round(percent)}%
      </span>
    </div>
  );
}

function GroupChip({ item }: { item: ScheduleItem }) {
  const color = groupColorFor(item.group.trim());
  if (item.group.trim() === "") return null;
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${color.edge} ${color.tint} ${color.text}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${color.dot}`} />
      {item.group.trim()}
    </span>
  );
}

export function NowCard({ items, now, onFocus, focusPreset }: Props) {
  const occurrences = listOccurrences(
    items.filter((item) => item.enabled),
    now,
    7,
  );
  const ongoing = pickOngoing(occurrences, now);
  const next = pickNext(occurrences, now);
  const stamp = now.getTime();

  if (ongoing) {
    const total = ongoing.end.getTime() - ongoing.start.getTime();
    const done = stamp - ongoing.start.getTime();
    const percent = total <= 0 ? 100 : Math.min(100, Math.max(0, (done / total) * 100));
    const color = colorFor(ongoing.item.colorId);
    return (
      <section className="animate-rise rounded-3xl border border-line bg-surface p-4">
        <header className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-muted">
          <span className={`h-2 w-2 rounded-full ${color.dot}`} />
          Đang diễn ra
          <span className="ml-auto whitespace-nowrap normal-case tracking-normal tabular-nums">
            kết thúc {formatClock(ongoing.end)}
          </span>
        </header>

        <div className="mt-3 flex items-center gap-3">
          <ProgressRing percent={percent} strokeClass={color.stroke} />
          <div className="min-w-0">
            <h2 className="line-clamp-2 text-lg leading-tight font-semibold">{ongoing.item.title}</h2>
            <p className="mt-1 text-sm text-muted tabular-nums">
              {ongoing.item.startTime}–{ongoing.item.endTime}{" "}
              <span className="whitespace-nowrap font-medium text-ink">
                · còn {countdownText(ongoing.end.getTime() - stamp)}
              </span>
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <GroupChip item={ongoing.item} />
            </div>
          </div>
        </div>

        {ongoing.item.note && <p className="mt-3 text-sm text-muted">{ongoing.item.note}</p>}

        <button
          type="button"
          onClick={() => onFocus(focusPreset)}
          className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl border border-line bg-raised text-sm font-semibold text-ink active:bg-line"
        >
          <PlayIcon className="h-4 w-4" />
          Tập trung {focusPreset} phút
        </button>
      </section>
    );
  }

  if (next) {
    const upcoming = occurrences.filter((entry) => entry.start.getTime() > stamp).slice(1, 4);
    return (
      <section className="animate-rise rounded-3xl border border-line bg-surface p-4">
        <header className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-muted">
          <BellIcon className="h-4 w-4" />
          Sắp tới
          <span className="ml-auto whitespace-nowrap normal-case tracking-normal">{relativeDayLabel(next.start, now)}</span>
        </header>
        <div className="mt-3">
          <h2 className="line-clamp-2 text-lg leading-tight font-semibold">{next.item.title}</h2>
          <p className="mt-1 text-sm text-muted">
            <span className="whitespace-nowrap tabular-nums">
              {next.item.startTime}–{next.item.endTime} · Thứ {dayLabel(next.start.getDay())}
            </span>
            {next.item.remindBeforeMinutes > 0 && (
              <span className="whitespace-nowrap"> · nhắc trước {next.item.remindBeforeMinutes} phút</span>
            )}
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <GroupChip item={next.item} />
          </div>
        </div>
        <p className="mt-3 whitespace-nowrap text-3xl font-semibold tabular-nums text-accent">
          {countdownText(next.start.getTime() - stamp)}
        </p>
        <p className="text-xs text-muted">đến lúc bắt đầu</p>

        {upcoming.length > 0 && (
          <ul className="mt-4 space-y-2 border-t border-line pt-3">
            {upcoming.map((entry) => {
              const tone = colorFor(entry.item.colorId);
              return (
                <li key={`${entry.item.id}-${entry.start.getTime()}`} className="flex items-center gap-2.5 text-sm">
                  <span className={`h-2 w-2 shrink-0 rounded-full ${tone.dot}`} />
                  <span className="w-12 shrink-0 tabular-nums text-muted">{formatClock(entry.start)}</span>
                  <span className="min-w-0 flex-1 truncate">{entry.item.title}</span>
                  <span className="shrink-0 text-xs text-muted">{relativeDayLabel(entry.start, now)}</span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    );
  }

  return (
    <section className="animate-rise rounded-3xl border border-dashed border-line bg-surface/60 p-5 text-center">
      <p className="text-sm text-muted">Không có mục nào đang chạy hoặc sắp tới trong 7 ngày tới.</p>
    </section>
  );
}
