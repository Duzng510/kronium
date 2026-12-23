import type { ScheduleItem } from "../types";
import { dayRangeLabel, reminderLabel } from "../time";
import { colorFor, groupColorFor } from "../theme";

interface Props {
  item: ScheduleItem;
  index: number;
  isLast: boolean;
  /** False while a group filter is on: every visible row already carries that label. */
  showGroup: boolean;
  onEdit: () => void;
  onToggle: () => void;
}

export function ItemRow({ item, index, isLast, showGroup, onEdit, onToggle }: Props) {
  const color = colorFor(item.colorId);
  const label = item.group.trim();
  const groupColor = groupColorFor(label);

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
        className={`flex min-h-16 w-full items-center gap-2.5 rounded-2xl border p-3 pr-2 text-left transition-colors active:bg-raised ${
          item.enabled ? `${color.edge} ${color.tint}` : "border-dashed border-line bg-surface/40 opacity-60"
        }`}
      >
        <span className="w-14 shrink-0">
          <span className="block text-base font-semibold tabular-nums">{item.startTime}</span>
          <span className="block text-xs text-muted tabular-nums">{item.endTime}</span>
        </span>

        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-medium">{item.title}</span>
          <span className="mt-0.5 flex items-center gap-1.5">
            {showGroup && label && (
              <span
                className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${groupColor.edge} ${groupColor.tint} ${groupColor.text}`}
              >
                {label}
              </span>
            )}
            <span className="min-w-0 truncate text-xs text-muted">
              {dayRangeLabel(item.daysOfWeek)} · {reminderLabel(item.remindBeforeMinutes)}
            </span>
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
