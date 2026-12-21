# T005: Add a side notes panel, exported with the schedule in one JSON file

- **Status:** REVIEW
- **Branch:** `feat/t005-notes`, cut from the T004 branch tip `41d0b9b` (originally `3a9e46d`, rebased once PR #4
  recorded its own link) **Profile:** service (Vite web app wrapped by
  Capacitor) **Depends:** T004 in git only (both move `src/store.ts` and `docs/TASKS.md`), not in behavior.
  This task moves `EXPORT_VERSION` 2 → 3, so it should land before any later task that touches `src/store.ts`
- **PR:** <https://github.com/Duzng510/kronium/pull/5>

## Goal

The user writes things that are not appointments — a thought, a list, a thing not to forget — in a **Ghi chú**
panel that lives beside the schedule, keeps them across restarts offline, and gets them in and out through
the same **Export JSON** / **Import JSON** buttons that already exist. Notes travel in the same single file as
the schedule, so one backup is one backup.

## Decisions the owner made (2026-12-21)

1. Notes are a **flat list with its own panel** (the `PomodoroPanel` overlay idiom) — not one box per day, and
   not linked to a `ScheduleItem`.
2. Export/import is **one file, schema bumped to `version: 3`**, carrying `items` and `notes` together.

## Out of scope

- Rich text, markdown, checkboxes, images, tags, folders, full-text search.
- Linking a note to a schedule item or a weekday, and surfacing notes in `NowCard` / `ItemRow`. The per-item
  `note` field on `ScheduleItem` (≤ 500 chars, `src/store.ts:13`) keeps its current meaning and is not merged
  into this feature.
- A second export button or a second file: the owner chose one file, so **Cài đặt** keeps exactly the two
  buttons it has today.
- Sync, cloud storage, or a backend — out of the product's scope (offline, no login).
- Editing `slotNumber`, the notification ID ranges, or `kronium:v2:items`.

## Plan

1. `src/types.ts` — `Note { id: string; text: string; createdAt: number; updatedAt: number; pinned: boolean }`,
   epoch ms for both timestamps.

2. `src/notes.ts` (new) — key **`kronium:v1:notes`** (a new key, so nothing migrates and an older build simply
   never reads it), plus `createNote(rawText)`, `editNote(note, rawText)`, `togglePin(note)`, `loadNotes()`,
   `saveNotes(notes)`, and one `sortNotes(notes)` comparator — `pinned` first, then `updatedAt` descending. The
   panel and the import path both call `sortNotes`, so the displayed order cannot drift from the stored order.
   `createNote` and `editNote` route their text through `coerceNote` rather than trimming again, so there is no
   second writer of the schema.

   *Deviation from the plan as written:* `coerceNote` ended up in `src/store.ts`, not `src/notes.ts`. The
   schedule importer has to call it, and `notes.ts` has to call it too; keeping it in `notes.ts` would have
   made `store.ts ↔ notes.ts` a cycle. Splitting along that line — **schema coercion in `store.ts`, behavior and
   the storage key in `notes.ts`** — keeps the dependency one-way and matches how `pomodoro.ts` is already laid
   out.

3. `src/store.ts` — reuse, do not re-implement: `uid`, `isRecord`, `text` and `MAX_NOTE` become exported from
   here and are imported by `notes.ts`, so there is still exactly one id mint and one type-guard.

4. `src/store.ts` serde — `EXPORT_VERSION = 3` and:
   - `serializeState(items, notes)` replaces `serializeItems`, emitting
     `{ app: "kronium", version: 3, exportedAt, items, notes }`.
   - `parseImport` returns `{ items, notes: Note[] | null, warnings, error }` with one distinction that has to
     hold literally: **absent `notes` field ⇒ `null` ⇒ stored notes are left alone** (a v1/v2 file, or a file
     from a build before this task); **`notes: []` present ⇒ the user cleared them ⇒ clear them on import**.
     Each coerced note goes through the same warning channel, and a note row that fails is skipped, never
     silently truncated.
   - `app` mismatch and `version > 3` keep today's behavior: reject the former, warn and ignore unknown fields
     for the latter.

5. `src/components/NotesPanel.tsx` (new) — overlay with header `Ghi chú · N`, the list of notes, a new note
   action, an inline `textarea` editor that writes `updatedAt` on save, and per-row `Ghim` / `Xóa`.

6. `src/components/icons.tsx` — a `NotesIcon` drawn like the existing icons (static classes only, so the
   Tailwind v4 scanner still emits what the panel uses).

7. `src/App.tsx` — a `notes` state booted from `loadNotes()`, a persist effect beside the existing
   `saveItems` effect, the header entry button, and both serde handlers passing `(items, notes)`.

8. `README.md` — the **Data** section gains `kronium:v1:notes` and the `version: 3` sentence.

## Forward and backward compatibility

Measured, not reasoned about: the v2-era build compiled from `git show 5df2547:src/store.ts`
(`EXPORT_VERSION = 2`, `parseImport` at `5df2547:src/store.ts:240`) reads a v3 file because it only looks at
`parsed.items` and treats a higher `version` as a warning, so the extra `notes` key is ignored and the schedule
still imports — see the I-group in **Evidence**. The reverse needs the `null` rule above: importing an old v2
file into the new build must not wipe the user's notes, which is C1 and I8.

## Resolved before implementation

- **The note length cap.** Ruled: reuse the repo's existing `MAX_NOTE = 500` (`src/store.ts`) instead of
  inventing `MAX_NOTE_TEXT`. A note and an item's note are the same kind of text, they already share the
  500-character bound, and one number means one rule: moving a line between the two never truncates it. The
  quota path `saveItems` already swallows stays the only guard; the file measured below — 4 items plus 3 notes —
  is 2,032 bytes, so this cap does not make that path reachable.

## Risk and rollback

- **Irreversible steps:** the `EXPORT_VERSION` bump. It only changes what the app *writes*: v1 and v2 files
  still import, and the export filename `kronium-<YYYY-MM-DD>.json` is unchanged, so a user has no reason to
  notice. `kronium:v2:items` and the notification IDs are not touched.
- **Undo:** `git revert`. On the device the new `kronium:v1:notes` key is inert for an older build — the
  schedule and its alarms survive; the notes themselves only disappear if the user deletes the key, and a file
  already exported as v3 still restores the schedule on the old build.
- **New dependency, secret or ADR needed:** none.

## Evidence

- **Gate:** `npm run typecheck` exit 0 and `npm run build` exit 0, both re-run after the `editNote` refactor
  below. Output: `dist/assets/index-D36-RYa8.js` 290.99 kB, `dist/assets/index-CcWWnIYF.css` 30.80 kB. Every
  utility class the panel depends on is present exactly once in that emitted CSS — `border-dashed`,
  `opacity-40`, `min-h-24`, `whitespace-pre-wrap`, `break-words`, `tabular-nums`, `pt-safe` — so nothing renders
  on a class the Tailwind v4 scanner failed to keep.

- **Law script:** `/tmp/kronium-t005-laws.cjs`, kept outside the repo like T001/T004's, run against the modules
  compiled with `npx tsc --ignoreConfig src/store.ts src/notes.ts --outDir /tmp/kronium-t005 --module commonjs
  --target es2022 --esModuleInterop --skipLibCheck` and a `localStorage` stub. **195 assertions, 0 failures**,
  in ten groups: the export envelope, a double round-trip, absent-vs-empty, `coerceNote`, the module's own
  functions, persistence, the schedule half staying untouched, future-version files, the shipped v2 build
  reading a v3 file, and fixed-string wiring in `src/App.tsx` / `src/store.ts` / `README.md` / the panel.

- **The laws bite:** `/tmp/kronium-t005-mutations.py` breaks the compiled library 15 ways and re-runs the suite.
  All 15 are caught — 14 by named assertions, 1 by a crash at the assertion that should have fired.

  | Mutation | Caught by |
  | --- | --- |
  | absent `notes` field returns `[]` (would wipe the device) | C1, C4, C11–C15, I8 |
  | `notes: []` returns `null` (the clear becomes a no-op) | crash at C7 |
  | no `updatedAt >= createdAt` clamp | D34, D35, D37b ×7 |
  | no 500-character cap | D17, D18, D20, D22, E10, E21 |
  | `pinned: Boolean(...)` instead of `=== true` | D23–D30 (4 cases) |
  | a junk-only `notes` array clears instead of staying silent | C16 |
  | sort ignores `pinned` | B4–B6, E3, E4, F4, F5, F14 |
  | sort ignores `updatedAt` | B4–B6, E3, E4, E6 |
  | `saveNotes` writes unsorted | F4 |
  | `loadNotes` returns unsorted | F14 |
  | `sortNotes` sorts in place | E1, E2, E4 |
  | an edit mints a new `id` | E15 |
  | an edit skips `coerceNote` | E14, E19, E20, E21, E23 |
  | an edit leaves `updatedAt` stale | E18 |
  | `App.tsx` sets notes unconditionally | J1 |

- **A bug the laws caught, not the tests.** `editNote` first re-implemented the trim-and-slice itself, so it
  would store `text: ""`. An empty note is invisible as a bug on screen — but `coerceNote` rejects a blank row,
  so the note would silently vanish on the next export → import cycle. Fixed at the root: the edit now re-enters
  `coerceNote` and returns `Note | null`, and `commitNoteEdit` refuses with the same "Chưa lưu" toast the
  composer uses. The panel's `disabled` guard stays as feedback, not as the rule. Mutation M13 trips five
  assertions, so the class is pinned rather than the instance.

- **A weak assertion the mutations caught.** E18 originally only compared `updatedAt` against a fixture value
  from 1970, so M14 (an edit that never bumps the timestamp) passed all 195 checks. E18 now bounds `updatedAt`
  between the wall clock read immediately before the call and `Date.now()`, and M14 fails it.

- **Live pass** — Chromium through the in-app browser against `npm run dev` on port 5199:
  - Header carries `Mở ghi chú` beside `Mở pomodoro` and `Mở cài đặt`; the overlay titles itself
    `Ghi chú · 0` with a `0/500` composer counter.
  - Three notes added → `Ghi chú · 3`, newest-edited first on screen and in `kronium:v1:notes`, both in the
    same order.
  - A whitespace-only composer leaves `Thêm ghi chú` disabled.
  - `Ghim` sets `aria-pressed="true"`, moves the row to the top of the list *and* of the stored array, and the
    other two rows keep their relative order.
  - Editing: a blank draft leaves `Lưu` disabled; a real edit preserved `id`, `createdAt` and `pinned`, bumped
    `updatedAt`, and re-sorted the list.
  - Delete is two taps: the first flipped the label to `Xác nhận xóa ghi chú fa670775` and left the count at 3,
    the second removed exactly that row and toasted the clipped text.
  - Export, captured at `URL.createObjectURL`: keys `app, version, exportedAt, items, notes`, `version: 3`,
    4 items, 3 notes pinned-first, 2,032 bytes.
  - Import, four files through the real `input[type=file]`: the v3 file restored 3 notes; a v2-shaped file with
    no `notes` key left all 3 in place and toasted `4 mục lịch, ghi chú giữ nguyên.`; `notes: []` cleared them
    and toasted `4 mục lịch · 0 ghi chú.`; a junk-only `notes` kept the device notes and surfaced both
    `Bỏ qua Ghi chú thứ 3 không phải object.` and `Mục \`notes\` không có ghi chú hợp lệ nào — giữ nguyên ghi
    chú đang có trên máy.`; a mixed file imported 1 and reported `Bỏ qua Ghi chú thứ 2 trống.`
  - A page reload kept the notes and their order; after clearing, the panel falls back to
    `Chưa có ghi chú nào. Viết gì đó ở ô trên, hoặc import từ file JSON của Kronium.`
  - The dev browser's own data was restored afterwards: the same 4 schedule items, `kronium:v1:notes` back to
    `[]`, and the dev server stopped.

- **Old build reading a new file** (I-group, measured against `git show 5df2547:src/store.ts` compiled
  separately, `EXPORT_VERSION = 2`): the schedule imports intact with slot numbers `[1, 2, 5]` preserved, the
  result raises the `version 3` newer-file warning, and the returned object has no `notes` property at all — an
  installed build can neither apply nor clear notes, which is what makes the bump safe to ship first.

- **Not verified here, still owed:** the panel at a real phone width and notes surviving an app kill under
  Capacitor, plus how `Intl.DateTimeFormat("vi-VN")` renders the `sửa lúc …` stamp on an Android WebView. The
  in-app browser cannot deliver pointer events (`NATIVE_BROWSER_VIEWPORT_UNAVAILABLE`, 0×0 viewport), so the
  whole pass above was driven through `evaluate_script` and `element.click()` — interaction and state were
  read, visual layout was not eyeballed. Notes raise no alarms, so the notification-ID law is untouched.

## Done when

Committed on `feat/t005-notes` with a PR opened (merging is the owner's call), and the row flips to
`DONE` @ `<merge sha>` after the owner sees the panel, one export/import round-trip and a note surviving an
app kill on the phone. `MAX_NOTE = 500` was ruled above, so nothing here waits on a new number.
