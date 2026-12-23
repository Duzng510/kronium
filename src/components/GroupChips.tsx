import { groupColorFor } from "../theme";

interface Props {
  groups: string[];
  active: string | null;
  counts: Record<string, number>;
  total: number;
  onSelect: (group: string | null) => void;
}

/** Filter by group label; `null` means show everything. Counts and labels are scoped to the selected day. */
export function GroupChips({ groups, active, counts, total, onSelect }: Props) {
  if (groups.length === 0) return null;

  return (
    <div
      role="group"
      aria-label="Lọc theo nhãn nhóm"
      className="no-scrollbar edge-fade-x -mx-4 flex gap-2 overflow-x-auto px-4"
    >
      <button
        type="button"
        aria-pressed={active === null}
        onClick={() => onSelect(null)}
        className={`min-h-11 shrink-0 whitespace-nowrap rounded-full border px-4 text-sm font-medium transition-colors ${
          active === null ? "border-accent bg-accent text-accent-ink" : "border-line bg-surface text-muted"
        }`}
      >
        Tất cả · {total}
      </button>
      {groups.map((group) => {
        const selected = group === active;
        const tone = groupColorFor(group);
        return (
          <button
            key={group}
            type="button"
            aria-pressed={selected}
            onClick={() => onSelect(selected ? null : group)}
            className={`flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-4 text-sm font-medium transition-colors ${
              selected ? "border-accent bg-accent/15 text-accent" : "border-line bg-surface text-muted"
            }`}
          >
            <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${tone.dot}`} />
            {group} · {counts[group] ?? 0}
          </button>
        );
      })}
    </div>
  );
}
