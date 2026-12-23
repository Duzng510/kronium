import { DAY_LABELS, WEEK_ORDER } from "../time";

interface Props {
  selected: number;
  today: number;
  counts: number[];
  onSelect: (day: number) => void;
}

export function DayTabs({ selected, today, counts, onSelect }: Props) {
  return (
    <div
      role="tablist"
      aria-label="Chọn thứ"
      className="no-scrollbar edge-fade-x -mx-4 flex gap-2 overflow-x-auto px-4"
    >
      {WEEK_ORDER.map((day) => {
        const active = day === selected;
        return (
          <button
            key={day}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onSelect(day)}
            className={`flex min-h-11 min-w-14 shrink-0 flex-col items-center justify-center gap-0.5 rounded-2xl border px-3 transition-colors ${
              active
                ? "border-accent bg-accent text-accent-ink"
                : "border-line bg-surface text-muted"
            }`}
          >
            <span className="text-sm font-semibold">{DAY_LABELS[day]}</span>
            <span className={`text-[10px] tabular-nums ${active ? "text-accent-ink/70" : "text-muted/70"}`}>
              {day === today ? "nay" : counts[day] || "—"}
            </span>
          </button>
        );
      })}
    </div>
  );
}
