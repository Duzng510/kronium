import type { ScheduleItem } from "./types";

export const MAX_COLOR_ID = 7;
export const DEFAULT_COLOR_ID = 0;

export interface ItemColor {
  id: number;
  name: string;
  /** Tailwind text class — must be a static string so the Tailwind v4 scanner emits the utility. */
  text: string;
  dot: string;
  tint: string;
  edge: string;
  stroke: string;
}

/** Fixed 8-color palette, matching the --color-c0..c7 variables in `src/index.css`. */
export const ITEM_COLORS: readonly ItemColor[] = [
  { id: 0, name: "Xanh dương", text: "text-c0", dot: "bg-c0", tint: "bg-c0/10", edge: "border-c0/45", stroke: "stroke-c0" },
  { id: 1, name: "Tím", text: "text-c1", dot: "bg-c1", tint: "bg-c1/10", edge: "border-c1/45", stroke: "stroke-c1" },
  { id: 2, name: "Vàng", text: "text-c2", dot: "bg-c2", tint: "bg-c2/10", edge: "border-c2/45", stroke: "stroke-c2" },
  { id: 3, name: "Xanh lá", text: "text-c3", dot: "bg-c3", tint: "bg-c3/10", edge: "border-c3/45", stroke: "stroke-c3" },
  { id: 4, name: "Hồng", text: "text-c4", dot: "bg-c4", tint: "bg-c4/10", edge: "border-c4/45", stroke: "stroke-c4" },
  { id: 5, name: "Cam", text: "text-c5", dot: "bg-c5", tint: "bg-c5/10", edge: "border-c5/45", stroke: "stroke-c5" },
  { id: 6, name: "Mỡ", text: "text-c6", dot: "bg-c6", tint: "bg-c6/10", edge: "border-c6/45", stroke: "stroke-c6" },
  { id: 7, name: "Xanh ngọc", text: "text-c7", dot: "bg-c7", tint: "bg-c7/10", edge: "border-c7/45", stroke: "stroke-c7" },
];

export function clampColorId(value: unknown): number {
  const parsed = typeof value === "number" ? Math.trunc(value) : Number.NaN;
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > MAX_COLOR_ID) return DEFAULT_COLOR_ID;
  return parsed;
}

export function colorFor(colorId: number): ItemColor {
  return ITEM_COLORS[clampColorId(colorId)] ?? ITEM_COLORS[DEFAULT_COLOR_ID];
}

/**
 * One color per group label, independent of the row's own `colorId`. `colorId` is free choice per
 * item, so two rows labelled "Cá nhân" can carry different colors and the pill stops being scannable.
 * A hash of the label keeps the mapping stable across restarts and needs no storage key; two distinct
 * labels can land on the same color, which costs nothing but a shared tint.
 */
export function groupColorFor(label: string): ItemColor {
  let sum = 0;
  for (let i = 0; i < label.length; i += 1) sum = (sum * 31 + label.charCodeAt(i)) % ITEM_COLORS.length;
  return ITEM_COLORS[sum] ?? ITEM_COLORS[DEFAULT_COLOR_ID];
}

/** The distinct group labels present in the schedule, in order of first appearance. */
export function existingGroups(items: ScheduleItem[]): string[] {
  const seen = new Set<string>();
  const groups: string[] = [];
  for (const item of items) {
    const label = item.group.trim();
    if (label && !seen.has(label)) {
      seen.add(label);
      groups.push(label);
    }
  }
  return groups;
}
