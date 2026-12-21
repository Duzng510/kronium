import type { ScheduleItem } from "../types";
import { DAY_LABELS, reminderLabel } from "../time";
import { colorFor } from "../theme";

interface Props {
  item: ScheduleItem;
  index: number;
  isLast: boolean;
  onEdit: () => void;
  onToggle: () => void;
}

export function ItemRow({ item, index, isLast, onEdit, onToggle }: Props) {
  const color = colorFor(item.colorId);
  const label = item.group.trim();

  return (
    <li className="animate-rise relative pl-7" style={{ animationDelay: `${Math.min(index, 8) * 45}ms` }}>
      <span
        aria-hidden="true"
        className={`absolute left-[7px] top-3 w-0.5 rounded-full bg-line ${isLast ? "h-4" : "bottom-0"}`}
      />
      <span
        aria-hidden="true"
        className={`absolute left-0 top-3 h-4 w-4 rounded-full border-2 border-ground ${item.enabled ? color.dot : "bg-raised"}`}
      />

      <button
        type="button"
        onClick={onEdit}
        className={`flex min-h-16 w-full items-center gap-3 rounded-2xl border p-3 pr-2 text-left transition-colors active:bg-raised ${
          item.enabled ? `${color.edge} ${color.tint}` : "border-dashed border-line bg-surface/40 opacity-60"
        }`}
      >
        <span className="w-16 shrink-0">
          <span className="block text-base font-semibold tabular-nums">{item.startTime}</span>
          <span className="block text-xs text-muted tabular-nums">{item.endTime}</span>
        </span>

        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="min-w-0 flex-1 truncate text-[15px] font-medium">{item.title}</span>
            {label && (
              <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${color.tint} ${color.text} border ${color.edge}`}>
                {label}
              </span>
            )}
          </span>
          <span className="mt-0.5 block truncate text-xs text-muted">
            {item.daysOfWeek.length === 7 ? "Mỗi ngày" : item.daysOfWeek.map((day) => DAY_LABELS[day]).join(" ")} · {reminderLabel(item.remindBeforeMinutes)}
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
            className={`relative h-7 w-12 rounded-full transition-colors ${item.enabled ? color.dot : "bg-raised"}`}
          >
            <span
              className={`absolute top-1 h-5 w-5 rounded-full transition-all ${
                item.enabled ? "left-6 bg-ground" : "left-1 bg-ink"
              }`}
            />
          </span>
        </span>
      </button>
    </li>
  );
}
