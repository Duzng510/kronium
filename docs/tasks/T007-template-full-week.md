# T007: Make the two schedule templates twelve full-week blocs with a part-of-day preview

- **Status:** REVIEW
- **Branch:** `feat/t007-template-full-week` **Profile:** service (Vite web app wrapped by Capacitor)
  **Depends:** T004 (`feat/t004-schedule-templates`) — it rewrites the rows that task introduced. Cut from
  `main` @ `40b9dff`, with `main` @ `6fd0402` merged in so the branch also carries T006's toast commits; that
  merge touched `README.md` and the registry table only.
- **PR:** #7 — <https://github.com/Duzng510/kronium/pull/7>

## Goal

The template sheet stops being a five-row teaser. A user picks **Sinh viên** or **Người đi làm** and gets a real
day: twelve blocs from waking to preparing for sleep, and because the whole point of a template is a shape you
can see coming, **every bloc repeats identically on all seven days** instead of landing on three weekdays. The
preview is grouped into the four parts of day so a long bloc is not lost between two sections, and the alert
budget stays where the owner put it: 9-11 alarms a day, not one per bloc.

## Decisions the owner made (2026-12-21)

1. **Keep 9-11 alerts a day.** Only the blocs that need announcing are armed — five in the student day, four in
   the worker day — so a full week lands at 9/11/10/11/10/11/9 alarms (CN..T7) rather than the 24-26 a
   fully-armed table would produce.
2. **No three-part-of-day spine bloc for the student.** The student table stays as signed; the longest student
   bloc touches two parts of day. Only the worker's `Ở công ty` 08:00-17:00 exercises the three-bucket rule.
3. **Diff-based `syncNotifications` is its own task (T008).** This task changes no notification code.
4. The two twelve-bloc tables and the **63-armed-entry** reading were confirmed in chat before any T007 code was
   written: 9 armed blocs (5 student, 4 worker) × 7 days. Summing the owner's 9/11/10/11/10/11/9 a-day budget gives
   the same 71 total pending entries once the 8 seed alerts are added, and an earlier note here said 168 — that
   figure counted all 24 blocs as if every one alerted, which `enabled: false` rules out.

## Numbers

| Name | Value | Who chose it |
| ---- | ----- | ------------ |
| blocs per template | 12 | owner (the tables above) |
| days per bloc | 7 (CN..T7) | owner — "lặp lại giống hệt hết tuần" |
| window | 05:00-23:59 | owner |
| alarms a day, both templates applied | 9-11 (measured 9/11/10/11/10/11/9) | owner's ceiling |
| armed blocs | 5 student, 4 worker | owner |
| bucket edges | Sáng 00:00-10:59 · Trưa 11:00-13:59 · Chiều 14:00-17:59 · Tối 18:00-23:59 | owner (from the signed tables) |
| preview lines | 14 per template = 12 rows + 2 stubs | derived |
| titles shared across the two templates | 4 | accepted — uniqueness is per template |

Nothing here is a threshold the agent invented: every number above is either in the tables the owner approved or
computed from them.

## Out of scope

- Any change to `src/notifications.ts`, `syncNotifications`, the id formula, or the cancel/reschedule sweep. The
  cost of the sweep at **71 pending entries** (63 armed template alerts + 8 from the seed list) is recorded in
  T008's row instead.
- Editing a template, saving your own as one, or a third template.
- De-duplicating the four titles both templates share, or merging the two templates when both are applied.
  Applying both is allowed and yields 24 more rows, which is what the tables say.
- Notes on template rows: every row ships with `note: ""`, exactly as the signed table. Adding prose is a content
  change the owner has not asked for.
- A weekly grid screen (still refused in T001).

## Plan

1. `src/templateBuckets.ts` (new): the four buckets, `bucketIndexAtMinute`, `bucketsTouched` on the half-open
   rule, and `previewRows` returning one line per preview row in reading order.
2. `src/templates.ts`: both tables rewritten to the twelve signed blocs, `daysOfWeek = [0..6]`, `enabled` per the
   alert budget, colors and group labels as approved.
3. `src/components/TemplateSheet.tsx`: render the preview grouped under the four bucket headings, full row first
   and a "kéo dài đến" continuation line in each later bucket; body scrolls, footer stays pinned.
4. `src/components/ItemRow.tsx`: a row that repeats all seven days reads **Mỗi ngày** instead of seven weekday
   tokens — a direct consequence of the new rows, not a redesign.
5. README **Schedule templates** paragraphs, this doc, and the T008 row in `docs/TASKS.md`.

## Template content

`colorId`: 0 Xanh dương · 1 Tím · 2 Vàng · 3 Xanh lá · 4 Hồng · 5 Cam · 6 Mỡ · 7 Xanh ngọc.
All 24 blocs carry `daysOfWeek = [CN..T7]`.

| Sinh viên | Giờ | colorId | Nhóm | Nhắc | Báo | Phần ngày |
| --- | --- | --- | --- | --- | --- | --- |
| Thức dậy, vệ sinh cá nhân | 05:30-06:15 | 3 | Cá nhân | — | — | Sáng |
| Ăn sáng | 06:15-06:45 | 2 | Cá nhân | — | — | Sáng |
| Lên lớp | 07:00-11:00 | 0 | Chính quy | 15′ | BÁO | Sáng |
| Ăn trưa | 11:00-12:00 | 2 | Cá nhân | — | — | Trưa |
| Ngủ trưa | 12:00-13:00 | 7 | Cá nhân | — | — | Trưa |
| Tự học ở thư viện | 13:00-16:00 | 1 | Học thêm | 10′ | BÁO | Trưa + stub Chiều |
| Tập thể dục | 16:00-17:30 | 5 | Thể dục | 15′ | BÁO | Chiều |
| Ăn tối cùng gia đình | 17:30-18:30 | 2 | Gia đình | — | — | Chiều + stub Tối |
| Học thêm online | 18:30-20:00 | 1 | Học thêm | 10′ | BÁO | Tối |
| Làm bài tập, ôn thi | 20:00-21:30 | 4 | Ôn thi | 5′ | BÁO | Tối |
| Đọc sách, giãn cơ | 21:30-22:30 | 7 | Cá nhân | — | — | Tối |
| Vệ sinh cá nhân, chuẩn bị ngủ | 22:30-23:30 | 6 | Cá nhân | — | — | Tối |

| Người đi làm | Giờ | colorId | Nhóm | Nhắc | Báo | Phần ngày |
| --- | --- | --- | --- | --- | --- | --- |
| Thức dậy, vệ sinh cá nhân | 05:30-06:15 | 3 | Cá nhân | — | — | Sáng |
| Ăn sáng | 06:15-07:00 | 2 | Cá nhân | — | — | Sáng |
| Di chuyển tới công ty | 07:00-08:00 | 6 | Công việc | 10′ | BÁO | Sáng |
| Ở công ty | 08:00-17:00 | 0 | Công ty | 15′ | BÁO | Sáng + stub Trưa + stub Chiều |
| Nghỉ trưa | 12:00-13:00 | 7 | Cá nhân | — | — | Trưa |
| Di chuyển về nhà | 17:00-18:00 | 6 | Công việc | — | — | Chiều |
| Ăn tối cùng gia đình | 18:00-19:00 | 2 | Gia đình | — | — | Tối |
| Học thêm buổi tối | 19:00-20:30 | 1 | Học thêm | 15′ | BÁO | Tối |
| Việc nhà | 20:30-21:30 | 4 | Gia đình | 5′ | BÁO | Tối |
| Tập nhẹ, giãn cơ | 21:30-22:15 | 5 | Thể dục | — | — | Tối |
| Đọc sách, không màn hình | 22:15-23:00 | 7 | Cá nhân | — | — | Tối |
| Vệ sinh cá nhân, chuẩn bị ngủ | 23:00-23:45 | 6 | Cá nhân | — | — | Tối |

## Design notes that carry weight

- **Half-open buckets.** `bucketsTouched` takes `bucketIndexAtMinute(end - 1)` because a bloc owns
  `[start, end)`. Without it `Lên lớp` 07:00-11:00 claims Trưa as well and the preview grows a stub the owner
  never approved. Four blocs end exactly on an edge (07:00-11:00, 12:00-13:00, 17:00-18:00, 11:00-12:00 start) and
  each is pinned to one bucket by law.
- **Sorting by `(bucket, start)` cannot invert time order**, because buckets are contiguous ascending ranges and
  every bloc starts in its own first bucket. Proved by assertion, not by eye.
- **Stubs are preview-only.** `previewRows` reads `template.items` and never feeds `appendItems`; the submit
  button still counts `template.items.length`, so a user is told "Thêm 12 mục" and gets 12.
- **`ALL_DAYS` is shared by all 24 rows.** Safe because every consumer copies: `coerceItem` rebuilds the array
  through a `Set`, and `ItemSheet` writes new arrays on every toggle. No code path mutates `daysOfWeek` in place.
- **Silence is not deletion.** A bloc with `enabled: false` still lands in the day list, dimmed with the alarm
  switch off — the user turns bells on per row. One consequence worth naming: `NowCard` filters on `enabled`, so a
  non-alerting template bloc will not show up in the "Sắp tới" card. That is the same rule any manually-silenced
  row already follows.

## Risk and rollback

Content risk dominates: twelve blocs per template is 24 more rows than before on a user who applies both, and
they overlap the three seeded samples (four pairs each, e.g. `Học Tiếng Anh 19:30-20:30` sits inside
`Học thêm online 18:30-20:00`). Overlap is legal in the data model and the day list sorts by start time, so the
worst case is a busy evening, not corruption. De-duplication was considered and left out of scope.

Rollback is `git revert` of this branch's single commit: `templateBuckets.ts` is new, and the other three files
revert to their T004 shapes. No storage key, schema version or export field changed, so no migration runs in
either direction.

## Evidence

_Gate, on the tree this doc is committed with:_

- `npm run typecheck` → exit 0. `npm run build` → exit 0, `dist/assets/index-B_eEKkmH.js` 294.65 kB,
  `dist/assets/index-CG4IQ-uh.css` 31.27 kB. Both were re-run after the doc edits, and the law suite re-run on
  that tree: 132 assertions, 0 failures.
- Cross-task check, both suites re-run against this tree:
  - **T005 (notes + v3 export): `pass=195 fail=0`.** `store.ts` and the export envelope are untouched.
  - **T004 (template append laws): `PASS=325 FAIL=2`.** Its five-row constants (`seeds.length + 5`, slots
    `4..8`, `13`, `[1,2,3,4,5]`) were retargeted to twelve rows in a copy of the throwaway script
    (`/tmp/kronium-t004-laws-t007.cjs`), because the owner changed the tables — every structural law still
    passes: no row carries `id`/`slotNumber`, seeds keep their slots and therefore their notification ids,
    applying twice stays legal, the junk path reports four skips rather than storing four bad rows, and an
    overrunning future edit is clamped. The two failures are `serde: still version 2` and its key list: T004
    pinned `version: 2` before T005 deliberately raised it to 3 and added `notes`. T005's own suite asserts the
    new shape and passes, so those two lines are a superseded expectation, not a regression from this task.

_After merging `main` @ `6fd0402` into this branch (T006's toast code now compiles here): `npx tsc --noEmit` →
exit 0 and `npm run build` → exit 0, `dist/assets/index-Z_Z5V68D.js` 298.11 kB and
`dist/assets/index-CMFYVJk0.css` 32.62 kB — both larger than the figures above because `src/toastDrag.ts` and the
grouped-card `ToastStack` are now part of the tree. The three law suites and the mutation script were **not**
re-run: they lived in `/tmp` outside the repo and no longer exist on disk, so the assertion counts quoted above
are no longer reproducible from this checkout._

_Law suite (throwaway, outside the repo): `/tmp/kronium-t007-laws.cjs`, run against the real compiled
`store/time/theme/templates/templateBuckets` modules. **132 assertions, 0 failures** in groups
A:25 (table shape), B:56 (bucket edges and the half-open rule), C:18 (`previewRows` contract),
D:10 (`appendItems` mints slots above the seed, skips nothing, leaves existing rows alone),
E:9 (the alarm plan: 9-11 a day, no two alerts share weekday+minute, ids 1011..1246 clear 950/999 and Int32),
G:8 (the tables and their bucket assignment are frozen to what the owner signed),
F:6 (export/import round trip keeps slots, enabled flags and therefore notification ids)._

_Mutation testing (`/tmp/kronium-t007-mutate.cjs`, patches only the compiled copy): **18 of 18 killed**, each
with a named assertion. Including `bucketOf(end)` instead of `end - 1` → FAIL B boundary bloc; a boundary sliding
by one minute → FAIL G bucket assignment; every bloc armed → FAIL E alerts per day; the shared week collapsed to
weekdays → FAIL A; a bloc grown a note → FAIL A._

_Live pass (dev server on :5199, DOM driven through the in-app browser):_

- Sinh viên preview renders 4 bucket headings with their spans and **14 lines**: the twelve blocs plus exactly two
  continuation lines (`Tự học ở thư viện kéo dài đến 16:00`, `Ăn tối cùng gia đình kéo dài đến 18:30`).
- Người đi làm preview renders **14 lines** with `Ở công ty kéo dài đến 17:00` appearing once in Trưa and once in
  Chiều, and the submit button reads **Thêm 12 mục vào lịch**.
- Applying both templates on a fresh seeded device: header **Lịch T2 · 26 mục** (2 seeds + 24 blocs), the toast
  live region reads `Đã thêm lịch mẫu — 12 mục từ mẫu Sinh viên.` with `aria-live="polite"`, and no
  **Bỏ qua mục mẫu** card appeared, i.e. `appendItems` skipped nothing on a real device state.
- A full-week row in the day list reads `Mỗi ngày · Đúng giờ bắt đầu`.
- The `kronium:*` localStorage keys were cleared after the pass and the dev server was shut down.

_Not verified here, still owed:_

- **Geometry.** The in-app browser surface reported a 0x0 viewport for this session, so `getBoundingClientRect`
  on the sheet is meaningless. What is proven structurally: the scrolling element is the body (`overflow-y-auto`),
  the footer is its sibling with `shrink-0` and a top border, and the form is capped at `max-h-[92dvh]` — so the
  Áp dụng button cannot scroll away. Seeing it actually scroll on a phone is owed with the rest of the on-device
  pass.
- Whether an armed template bloc really fires on a phone (T004's same open item), and whether 24 extra rows leave
  the day list usable.

## Done when

Both templates ship twelve full-week blocs matching the tables above, the preview groups them by part of day
with continuation lines and a pinned Áp dụng button, the alarm budget stays at 9-11 a day, and the owner has seen
the sheet on the device and confirms it. Then `DONE` with a merge sha.
