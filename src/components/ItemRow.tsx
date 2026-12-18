import type { ScheduleItem } from "../types";
import { DAY_LABELS, reminderLabel } from "../time";

interface Props {
  item: ScheduleItem;
  onEdit: () => void;
  onToggle: () => void;
}

export function ItemRow({ item, onEdit, onToggle }: Props) {
  return (
    <button
      type="button"
      onClick={onEdit}
      className={`flex min-h-16 w-full items-center gap-3 rounded-2xl border p-3 pr-2 text-left transition-colors active:bg-raised ${
        item.enabled
          ? "border-line bg-surface"
          : "border-dashed border-line bg-surface/40 opacity-55"
      }`}
    >
      <span className="w-16 shrink-0">
        <span className="block text-base font-semibold tabular-nums">{item.startTime}</span>
        <span className="block text-xs text-muted tabular-nums">{item.endTime}</span>
      </span>

      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-medium">{item.title}</span>
        <span className="mt-0.5 block truncate text-xs text-muted">
          {item.daysOfWeek.map((day) => DAY_LABELS[day]).join(" ")} ·{" "}
          {reminderLabel(item.remindBeforeMinutes)}
        </span>
        {item.note && <span className="mt-0.5 block truncate text-xs text-muted/80">{item.note}</span>}
      </span>

      <span
        role="switch"
        aria-checked={item.enabled}
        aria-label={item.enabled ? `Tắt báo thức cho ${item.title}` : `Bật báo thức cho ${item.title}`}
        tabIndex={0}
        onClick={(event) => {
          event.stopPropagation();
          onToggle();
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            event.stopPropagation();
            onToggle();
          }
        }}
        className="flex h-11 w-14 shrink-0 cursor-pointer items-center justify-center focus-visible:outline-2 focus-visible:outline-accent"
      >
        <span
          className={`relative h-7 w-12 rounded-full transition-colors ${
            item.enabled ? "bg-accent" : "bg-raised"
          }`}
        >
          <span
            className={`absolute top-1 h-5 w-5 rounded-full bg-ink transition-all ${
              item.enabled ? "left-6" : "left-1"
            }`}
          />
        </span>
      </span>
    </button>
  );
}
