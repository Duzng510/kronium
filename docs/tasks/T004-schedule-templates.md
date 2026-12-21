# T004: Add schedule templates (Sinh viên / Người đi làm) that append into the current plan

- **Status:** REVIEW
- **Branch:** `feat/t004-schedule-templates` **Profile:** service (Vite web app wrapped by Capacitor)
  **Depends:** none — it builds on the v2 schema and the group/color fields already on `main`
- **PR:** — (committed on the task branch, not pushed; opening it is the owner's call)

## Goal

A user who has never built a schedule gets a working week in two taps: open **Cài đặt / Báo thức → Chọn lịch
mẫu**, pick `Sinh viên` or `Người đi làm`, and the sample rows land in the existing list with their colors,
group labels and alarms already armed. Picking a template is available at any time, not only on first run.

## Decisions the owner made (2026-12-21)

1. Applying a template **appends** to the current schedule — it never replaces it, and there is no
   first-run onboarding gate.
2. Exactly **two templates, hardcoded in `src/templates.ts`** as TypeScript data, so the compiler checks the
   shape and no JSON asset or runtime fetch is added.

## Out of scope

- Editing a template in-app, saving the user's own schedule as a template, or a template gallery beyond the
  two rows.
- De-duplicating: pressing the same template twice adds a second copy. Appending is the chosen semantics,
  and the user removes what they do not want through the existing sheet.
- Replacing the schedule wholesale, and any first-run screen. Both were considered and declined above.
- Any change to `kronium:v2:items`, `slotNumber` semantics, the notification ID formula, or `EXPORT_VERSION`.
- A weekly grid screen (still refused in T001).

## Plan

1. `src/templates.ts` (new) —

   ```ts
   export type TemplateId = "student" | "worker";
   export interface ScheduleTemplate {
     id: TemplateId;
     label: string;                                     // UI copy: "Sinh viên" / "Người đi làm"
     summary: string;                                    // one line shown under the label
     items: readonly Omit<ScheduleItem, "id" | "slotNumber">[];
   }
   export const TEMPLATES: readonly ScheduleTemplate[];
   export function templateById(id: TemplateId): ScheduleTemplate;
   ```

   Dropping `id` **and** `slotNumber` from the type is the load-bearing part: template data cannot carry an
   identifier, so it cannot claim a user's slot or collide with an existing row's id. The mint of both lives
   only in `appendItems`.

2. `src/store.ts` — export `appendItems(existing, additions)`, returning `{ items, added, skipped }`. Each row
   is passed through `coerceItem`, the same guard an imported file passes (title/time/day validation, the
   `MAX_TITLE` / `MAX_GROUP` truncation, `clampColorId`), and the accepted rows go through the existing private
   `normalizeSlots` over `existing.concat(accepted)`. Because `normalizeSlots` walks in array order and keeps a
   slot that is already owned, putting the user's list first means **every existing item keeps its
   `slotNumber` by construction** and therefore keeps its notification ID `1000 + slotNumber * 10 + jsDay`.
   `appendItems` never mints an id itself — `coerceItem` does — so there is still one validation path and one
   numbering path (the other caller of `normalizeSlots` is `parseImport`).

3. `src/components/TemplateSheet.tsx` (new) — an overlay in the `ItemSheet` idiom: two `aria-pressed`
   buttons for the templates, the rows each template would add (title, `DAY_LABELS` + `HH:mm–HH:mm`), and a
   confirm button labelled `Thêm N mục vào lịch`.

4. `src/components/SettingsPanel.tsx` — a `Thời gian biểu mẫu` group holding one `actionClass` button,
   `Chọn lịch mẫu`, wired to a new `onOpenTemplates` prop.

5. `src/App.tsx` — `templateSheet` state plus `applyTemplate(id)` calling `appendItems`. The existing
   `useEffect` on `items` (`src/App.tsx:132`) already persists and calls `syncNotifications`, so a template
   apply needs **zero new notification code** — that is the check that no second alarm path was introduced.

## Template content

The rows below are a starting shape, not the owner's real timetable; titles and times are expected to be
edited before merge. `daysOfWeek` uses `0 = CN … 6 = T7`.

| `student` — "Sinh viên"                       | days | time      | group      | colorId | remind |
| --------------------------------------------- | ---- | --------- | ---------- | ------- | ------ |
| Lên lớp                                        | T2–T6 | 07:30–11:00 | Chính quy  | 0 | 15 |
| Tự học ở thư viện                              | T2, T4 | 13:00–15:00 | Học thêm | 1 | 10 |
| Học nhóm                                       | T3   | 19:00–20:30 | Học nhóm   | 4 | 10     |
| Tập thể dục                                    | T5   | 17:00–18:00 | Thể dục    | 2 | 30     |
| Ôn thi                                         | T7   | 09:00–11:00 | Ôn thi     | 5 | 10     |

| `worker` — "Người đi làm"                     | days | time      | group      | colorId | remind |
| --------------------------------------------- | ---- | --------- | ---------- | ------- | ------ |
| Vào ca sáng                                    | T2–T6 | 08:00–12:00 | Công ty    | 0 | 20     |
| Nghỉ trưa                                      | T2–T6 | 12:00–13:00 | Cá nhân    | 3 | 0      |
| Làm buổi chiều                                 | T2–T6 | 13:00–17:00 | Công ty    | 0 | 15     |
| Học thêm buổi tối                              | T3, T5 | 19:30–21:00 | Học thêm | 1 | 10     |
| Đi chợ và nấu ăn                               | T7   | 08:00–09:30 | Gia đình   | 6 | 15     |

Every row must satisfy the bounds the store already enforces — `title` ≤ 120, `group` ≤ 24
(`MAX_GROUP`, `src/store.ts:13`), `remindBeforeMinutes` 0–1439, `endTime > startTime` (`endsAfterStart`) —
and one assertion in the gate re-checks them so a future template edit cannot slip past.

## Risk and rollback

- **Irreversible steps:** none. No key is renamed, `kronium:v1:items` / `kronium:v1:pomodoro` /
  `kronium:v1:theme` are untouched, and appending deletes nothing.
- **Undo:** `git revert` once committed. On the device the added rows are ordinary items, so removing them
  through the existing sheet restores the previous state; `slotNumber` of the rows that were already there
  never moved.
- **New dependency, secret or ADR needed:** none.

## Evidence

- **Gate:** `npm run typecheck` exit 0; `npm run build` exit 0 → `dist/assets/index-DrRzo25c.css` 30.45 kB,
  `dist/assets/index-CePGrhlY.js` 283.88 kB.
- **Artifact layer:** a fixed-string grep of the built CSS finds `.text-\[10px\]`, `.text-\[11px\]`,
  `.max-h-\[92dvh\]`, `.bg-ground\/50`, `.animate-sheet-in` and `.pb-safe` — the sheet's classes were emitted,
  not just declared in source.
- **Laws:** 159 assertions, `PASS=159 FAIL=0`, exit 0. A throwaway script (`/tmp/kronium-t004-laws.cjs`) runs
  against the CommonJS compile of `src/store.ts` + `src/templates.ts`, matching T001's practice of keeping the
  gate script out of the repo: bounds over all 10 template rows, no `id`/`slotNumber` key present on any row,
  seed slots 1…3 preserved with their notification IDs, template landing on 4…8, a second apply taking 9…13
  with unique ids and slots, an empty schedule starting at 1, four junk rows all rejected, and the
  title/group/note clamps.
- **RED before GREEN:** two mutations of the compiled module. Reversing `existing.concat(accepted)` ⇒
  `PASS=139 FAIL=20`, including `append: seed 1 keeps slotNumber — 6 vs 1` and the per-weekday notification-ID
  cases. Replacing the `coerceItem` call with a raw spread ⇒ `PASS=152 FAIL=7`, with the junk rows accepted and
  the three clamps overrunning. Restoring the pristine compile ⇒ `PASS=159 FAIL=0`.
- **Browser, live:** the settings section renders `Thời gian biểu mẫu` with `Chọn lịch mẫu` (measured height
  62 px). The sheet opens with exactly one `aria-pressed="true"` among the two template buttons, the submit
  reads `Thêm 5 mục vào lịch`, switching to `Người đi làm` swaps the preview to the five worker rows. Applying
  it takes the stored list from 4 to 9 items with head slots `[1,2,3,4]` unchanged and new slots `5…9`, all ids
  and slots unique, the sheet closes, the toast reads `Đã thêm lịch mẫu · 5 mục từ mẫu Người đi làm.` and the
  heading becomes `Lịch T2 · 7 mục`. A second apply of `Sinh viên` gives 14 items on slots `10…14`.
  `kronium:v2:items` was then restored to the pre-test snapshot and reloaded — the app comes back at 4 items.
- **Not verifiable on this machine:** no screenshot and no pointer input — the in-app browser reports
  `NATIVE_BROWSER_VIEWPORT_UNAVAILABLE` (viewport 0×0, `attached=false`, `visibilityState=hidden`), so the
  clicks above were dispatched as `element.click()` from page scripts and only computed styles and DOM text
  were read. Two things still need the phone: how the sheet looks at a real width, and whether an added row
  actually fires its alarm (the re-arm rides the existing `items` effect, so it is untested by these checks).

## Done when

Committed on `feat/t004-schedule-templates` with a PR opened (merging is the owner's call), the template
content signed off by the owner, and the row flipped to `DONE` @ `<merge sha>`.
