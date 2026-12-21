import { toMinutes } from "./time";

export interface DayBucket {
  /** Machine key, used for React keys and laws. */
  id: "morning" | "noon" | "afternoon" | "evening";
  /** UI copy. */
  label: string;
  /** UI copy shown next to the label. */
  span: string;
  /** First minute that belongs to this bucket. */
  from: number;
  /** Last minute that belongs to this bucket, inclusive. */
  to: number;
}

/**
 * The four parts of day the template preview groups its blocs under. `to` is inclusive so the halves stay
 * contiguous without a gap: Sáng covers 00:00-10:59, Trưa 11:00-13:59, Chiều 14:00-17:59, Tối 18:00-23:59.
 */
export const DAY_BUCKETS: readonly DayBucket[] = [
  { id: "morning", label: "Sáng", span: "00:00-10:59", from: 0, to: 659 },
  { id: "noon", label: "Trưa", span: "11:00-13:59", from: 660, to: 839 },
  { id: "afternoon", label: "Chiều", span: "14:00-17:59", from: 840, to: 1079 },
  { id: "evening", label: "Tối", span: "18:00-23:59", from: 1080, to: 1439 },
];

/** Total on any number: a minute below the first bucket lands in Sáng, above the last lands in Tối. */
export function bucketIndexAtMinute(minute: number): number {
  let index = DAY_BUCKETS.length - 1;
  while (index > 0 && minute < DAY_BUCKETS[index].from) index -= 1;
  return index;
}

/**
 * The bloc owns `[startTime, endTime)`, so the last minute it touches is `endTime - 1`. A bloc that ends
 * exactly on a boundary belongs to the earlier bucket only and must not leak a stub into the next part of day.
 */
export function bucketsTouched(startTime: string, endTime: string): number[] {
  const first = bucketIndexAtMinute(toMinutes(startTime));
  const last = bucketIndexAtMinute(Math.max(toMinutes(endTime) - 1, 0));
  const touched: number[] = [];
  for (let index = first; index <= last; index += 1) touched.push(index);
  return touched;
}

export interface PreviewRow {
  bucketIndex: number;
  rowIndex: number;
  /** A bloc that reaches a later part of day is repeated there as a continuation, not as a new item. */
  stub: boolean;
}

/**
 * One entry per preview line, in reading order. A bloc that spans several parts of day keeps its full row
 * under the first bucket and spawns one stub row per bucket after it, so nothing in the day is missing.
 * Stubs are preview-only: they are never handed to `appendItems`.
 */
export function previewRows(rows: readonly { startTime: string; endTime: string }[]): PreviewRow[] {
  const perBucket: PreviewRow[][] = DAY_BUCKETS.map(() => []);
  for (const [rowIndex, row] of rows.entries()) {
    for (const [position, bucketIndex] of bucketsTouched(row.startTime, row.endTime).entries()) {
      perBucket[bucketIndex].push({ bucketIndex, rowIndex, stub: position > 0 });
    }
  }
  return perBucket.flat();
}
