import type { ScheduleItem } from "../types";
import {
  countdownText,
  dayLabel,
  listOccurrences,
  pickNext,
  pickOngoing,
  relativeDayLabel,
} from "../time";
import { BellIcon, ClockIcon } from "./icons";

interface Props {
  items: ScheduleItem[];
  now: Date;
}

export function FocusCard({ items, now }: Props) {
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
    return (
      <section className="rounded-3xl border border-line bg-surface p-5">
        <header className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-accent">
          <BellIcon className="h-4 w-4" />
          Đang diễn ra
          <span className="ml-auto tabular-nums text-muted">{Math.round(percent)}%</span>
        </header>
        <h2 className="mt-3 text-2xl leading-tight font-semibold">{ongoing.item.title}</h2>
        <p className="mt-1 text-sm text-muted">
          {ongoing.item.startTime}–{ongoing.item.endTime} · còn{" "}
          <span className="font-medium text-ink">
            {countdownText(ongoing.end.getTime() - stamp)}
          </span>
        </p>
        <div className="mt-4 h-2 overflow-hidden rounded-full bg-raised">
          <div
            className="h-full rounded-full bg-accent transition-[width] duration-700 ease-out"
            style={{ width: `${percent}%` }}
          />
        </div>
        {ongoing.item.note && <p className="mt-3 text-sm text-muted">{ongoing.item.note}</p>}
      </section>
    );
  }

  if (next) {
    return (
      <section className="rounded-3xl border border-line bg-surface p-5">
        <header className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-accent">
          <ClockIcon className="h-4 w-4" />
          Sắp tới
          <span className="ml-auto normal-case tracking-normal text-muted">
            {relativeDayLabel(next.start, now)}
          </span>
        </header>
        <h2 className="mt-3 text-2xl leading-tight font-semibold">{next.item.title}</h2>
        <p className="mt-1 text-sm text-muted">
          {next.item.startTime}–{next.item.endTime} · Thứ {dayLabel(next.start.getDay())}
          {next.item.remindBeforeMinutes > 0 &&
            ` · nhắc trước ${next.item.remindBeforeMinutes} phút`}
        </p>
        <p className="mt-4 text-3xl font-semibold tabular-nums text-accent">
          {countdownText(next.start.getTime() - stamp)}
        </p>
        <p className="text-xs text-muted">đến lúc bắt đầu</p>
        {next.item.note && <p className="mt-3 text-sm text-muted">{next.item.note}</p>}
      </section>
    );
  }

  return (
    <section className="rounded-3xl border border-dashed border-line bg-surface/60 p-5 text-center">
      <p className="text-sm text-muted">
        Không có mục nào đang chạy hoặc sắp tới trong 7 ngày tới.
      </p>
    </section>
  );
}
