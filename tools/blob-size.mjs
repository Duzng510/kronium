#!/usr/bin/env node
// The measurement behind the snapshot byte ceiling (spec §2.3): `node tools/blob-size.mjs`.
// It lives in the repo because the ceiling is only defensible while the number that produced it can be re-run,
// and the script that produced it sat in /tmp, which is tmpfs here. Byte counts are UTF-8, minified first,
// because the minified form is what the cloud path sends and what the database CHECK measures.
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const store = await import(pathToFileURL(join(ROOT, "src/store.ts")).href);
const { TEMPLATES } = await import(pathToFileURL(join(ROOT, "src/templates.ts")).href);

const { MAX_GROUP, MAX_NOTE, MAX_TITLE, appendItems, buildBlob, uid } = store;

/** The ceiling is a UTF-8 byte bound, so the filler is Vietnamese: 3-byte code points, the worst realistic case. */
function filler(unit, limit) {
  return unit.repeat(Math.ceil(limit / unit.length)).slice(0, limit);
}

const CEILING_ITEM = {
  id: uid(),
  slotNumber: 1,
  title: filler("Tiết học thêm buổi tối ", MAX_TITLE),
  daysOfWeek: [1, 2, 3, 4, 5],
  startTime: "19:30",
  endTime: "20:30",
  remindBeforeMinutes: 10,
  note: filler("Ôn từ vựng và nghe một bài giảng. ", MAX_NOTE),
  enabled: true,
  colorId: 0,
  group: filler("Nhóm môn học ", MAX_GROUP),
};

const CEILING_NOTE = {
  id: uid(),
  text: filler("Ghi chú dài cho bản tóm tắt bài học. ", MAX_NOTE),
  createdAt: 1_700_000_000_000,
  updatedAt: 1_700_000_000_000,
  pinned: false,
};

function size(items, notes, record) {
  const blob = buildBlob(items, notes, record);
  return {
    minified: Buffer.byteLength(JSON.stringify(blob)),
    indented: Buffer.byteLength(JSON.stringify(blob, null, 2)),
  };
}

function recordWith(days) {
  const byDay = {};
  for (let index = 0; index < days; index += 1) {
    const value = new Date(2026, 11, 25);
    value.setDate(value.getDate() - index);
    const key = `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
    byDay[key] = { sessions: (index % 5) + 1, minutes: ((index % 5) + 1) * 25 };
  }
  return { session: null, cycle: 0, presetMinutes: 25, days: byDay };
}

const templateRows = appendItems([], [...TEMPLATES[0].items, ...TEMPLATES[1].items]).items;
const notes5 = Array.from({ length: 5 }, () => ({ ...CEILING_NOTE, id: uid() }));

console.log(`kronium blob sizes — ${new Date().toISOString()}`);
console.log(`EXPORT_VERSION ${store.EXPORT_VERSION} · items at their store.ts ceilings (${MAX_TITLE}/${MAX_NOTE}/${MAX_GROUP})\n`);
console.log("subject                                                    minified      indented");

const cases = [
  ["envelope: no items, no notes, no pomodoro", () => size([], [], null)],
  ["+ 1 item at the ceiling", () => size([CEILING_ITEM], [], null)],
  ["+ 10 items at the ceiling", () => size(Array.from({ length: 10 }, (_, i) => ({ ...CEILING_ITEM, slotNumber: i + 1, id: uid() })), [], null)],
  ["+ 1 note at the ceiling", () => size([], [CEILING_NOTE], null)],
  ["+ 24 blocs (both templates), 5 notes", () => size(templateRows, notes5, null)],
  ["+ pomodoro block, 0 day stats", () => size([], [], recordWith(0))],
  ["+ pomodoro block, 60 day stats", () => size([], [], recordWith(60))],
  ["the shipped shape: 24 blocs, 5 notes, 60 stats", () => size(templateRows, notes5, recordWith(60))],
];

const measured = cases.map(([label, run]) => [label, run()]);
for (const [label, value] of measured) {
  console.log(`${label.padEnd(57)} ${String(value.minified).padStart(8)} B ${String(value.indented).padStart(9)} B`);
}

const envelope = measured[0][1].minified;
const per = (index, count) => (measured[index][1].minified - envelope) / count;
const statsDelta = measured[6][1].minified - measured[5][1].minified;
const perTemplateItem = per(4, 24) - (5 * (measured[3][1].minified - envelope)) / 24;

console.log("\nper-unit deltas, minified:");
console.log(`  item at the ceiling   ${per(1, 1).toFixed(1)} B`);
console.log(`  template-like item    ${perTemplateItem.toFixed(1)} B`);
console.log(`  note at the ceiling   ${(measured[3][1].minified - envelope).toFixed(1)} B`);
console.log(`  pomodoro block, empty ${(measured[5][1].minified - envelope).toFixed(1)} B`);
console.log(`  day stat              ${(statsDelta / 60).toFixed(1)} B`);

const CEILING = 524_288;
const room = CEILING - envelope - (measured[5][1].minified - envelope) - 60 * (statsDelta / 60);
console.log(`\nceiling check (payload <= ${CEILING} B, spec §2.3):`);
console.log(`  budget left for items after the envelope, an empty pomodoro block and 60 stats: ${Math.floor(room)} B`);
console.log(`  worst-case items that still fit: ${Math.floor(room / (measured[1][1].minified - envelope))}`);
console.log(`  template-like items that fit:    ${Math.floor(room / perTemplateItem)}`);
console.log(`  24-bloc + 5-note + 60-stat snapshot uses ${((measured[7][1].minified / CEILING) * 100).toFixed(2)}% of it`);
