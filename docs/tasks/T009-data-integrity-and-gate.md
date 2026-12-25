# T009: Stop data loss on corrupt storage, close import/export and pomodoro defects, build the first gate

- **Status:** DONE
- **Branch:** `fix/t009-data-integrity-and-gate`, cut from `main` @ `8b764a5`
  **Profile:** `Mobile` (`android/`, Capacitor) + `UI app (web)` (`src/`) — **Depends:** none; T008 owns the
  diff-based notification sync this task deliberately does not re-implement
- **PR:** [PR #9](https://github.com/Duzng510/kronium/pull/9) — opened by this branch, merged by the owner
- **Landed:** `main` @ `3ce986e` (PR #9, merged 2026-12-24; second parent `c0e6d34`, the branch tip)
- **Agent scope:** may push this branch and open the PR; may **not** merge. The `DONE` flip was withheld until the
  owner ordered it on 2026-12-25, and landed as `docs/t009-done-flip` rather than inside the feature branch — the
  citation only becomes true after their merge.

## Goal

`localStorage` is the only store this app has, and today a single unreadable byte in it destroys the whole
schedule: `src/store.ts:161-163` turns a parse failure into `[]`, `src/App.tsx:218-227` then persists that
`[]` on mount, so the user loses every entry and every alarm with no copy left behind. Five more defects in
the same trust boundary (untrusted import files) and in the pomodoro UI either destroy data, white-screen a
panel, or tell the user something that did not happen.

The task also closes the gap recorded in [AGENTS.md](../../AGENTS.md) §4/§6: there is no test runner and no
single gate, so none of this was checkable before it was fixed.

## Decisions the owner made (2026-12-24)

1. **Named yes for the test runner** (law 18): `vitest` as a `devDependency`, `environment: "node"`, with a
   hand-written `localStorage` fake in `src/testLocalStorage.ts`. **`jsdom` was deliberately not taken** — no
   test needs a DOM, and component behavior is checked in a real browser against `npm run dev` instead.
   Vitest 5.1.2 peer-accepts `vite ^6.4.0 || ^7 || ^8` (repo is on 8.4.4) and `node >=22.12` (CI is on 24).
2. **Step 8 is a documentation fix, not a behavior fix:** the README claim is corrected to what the code
   actually arms. Arming the break-end alert too (a second pomodoro id, cancelled on pause/stop) is left as a
   candidate task, because it cannot be observed on this machine — there is no device, emulator, `adb`,
   `sdkmanager` or `ANDROID_HOME` here (measured 2026-12-24: `which adb sdkmanager emulator` → all absent).
3. **The four blind points stay open as debt** with a measurement recipe per point, and this doc never writes
   "works" for an unobserved case.

## Out of scope

- `android/**` and `capacitor.config.ts` — not touched, not even by `npx cap sync`, which rewrites
  `android/app/src/main/assets/public`. The gate is report-only and never runs it (law 2).
- The storage key names `kronium:v1:items`, `kronium:v2:items`, `kronium:v1:notes`, `kronium:v1:pomodoro` and
  the alarm-id invariant `1000 + slotNumber * 10 + jsDay` — unchanged.
- The v1 → v2 migration itself.
- T008's diff-based `syncNotifications`. This task only stops a stale sync from landing (step 7).
- Splitting the rest of `App.tsx` (schedule, notes, import/export handlers) into hooks — recorded below under
  "Not in this task".

## Plan (running record: one commit per step, ticked with its own evidence)

- [x] **1.** Verification foundation: `vitest` devDependency, `src/testLocalStorage.ts`, the first tests,
  `tools/verify.sh` as the single report-only gate, and the gap lines in `AGENTS.md` §4/§6 and README §The gate
  updated to match. Files: `package.json`, `package-lock.json`, `vite.config.ts`, `tools/verify.sh`, `src/*.test.ts`.
- [x] **2.** `src/store.ts:150-163,254-255`, `src/notes.ts:42-44`, `src/App.tsx:218-231`: tell *empty* apart
  from *corrupt*. On corrupt: keep the original bytes in a `:corrupt:<ts>` backup key, do not auto-save, do not
  sweep alarms, toast the user, and leave import as the way back.
- [x] **3.** `src/store.ts:287-290` (was 211-213): clamp `epochMs` to `Date`'s representable range and reject
  non-finite, so an imported `updatedAt: 1e20` cannot reach `Intl.DateTimeFormat.prototype.format` (measured: it
  throws `RangeError: Invalid time value`).
- [x] **4.** `src/store.ts:427-429` (was 343-345): a schema-correct backup with `items: []` is legal (README already says
  emptying the list is legal); report an error only when the field is missing, is not an array, or every entry
  was rejected. `notes` must still be read.
- [x] **5.** `src/store.ts:83,308`: deduplicate `id` on load and on import — `coerceItem` keeps whatever id the
  file carried and `normalizeSlots` only repairs `slotNumber`, so two rows with one id survive together and
  `App.tsx:336`, `ItemRow` `key` and toggle/delete all hit both rows.
- [x] **6.** `src/components/PomodoroPanel.tsx:156-173` (now 166-176), `src/App.tsx:419-422`: "Hoàn tất sớm" only exists
  during `phase === "work"`, and the toast reports what `completeNow` actually did instead of always claiming a
  session was credited.
- [x] **7.** `src/App.tsx:230-240` + `src/notifications.ts:150-170`: two overlapping syncs can leave an alarm
  for an entry the user switched off. Cheapest fix only — a generation token that blocks a superseded
  `schedule()` — and the finding is appended to T008's existing registry line as an acceptance criterion.
  Done as `src/syncGuard.ts`: the token alone would abandon a half-run sweep, so the requests are also queued.
- [x] **8.** `README.md:155-156`: the background-alert claim is corrected to the one-notification reality.
- [x] **9.** UI and docs sweep, one commit each: (a) `Thứ {dayLabel}` renders "Thứ T2"/"Thứ CN"
  (`src/components/NowCard.tsx:131`, `src/time.ts:168`) — `b69fb8d`;
  (b) `ItemSheet.tsx:75,118,153,254` hardcodes 24/120/500 that `store.ts:12-14` owns — `b1016a7`; (c) `index.html:9`
  `theme-color` matches no token and the sheets use `bg-black/65` outside the palette — `a111d89`; (d) `App.tsx:184-185`
  comment overclaims and the god component loses `useToasts`/`usePomodoro` — `3f0f03c`; (e) `build-apk.yml:3-7`
  (measured: `:3-8`) ignores PRs entirely, so nothing runs on the branch under review — `110b9fd`.

## Risk and rollback

- **Irreversible steps:** none in code. Step 2 *reduces* irreversibility: it is the change that stops the app
  from overwriting user data. The one new behavior that writes storage is the `:corrupt:<ts>` backup key, which
  only ever creates a key and never deletes one.
- **Undo:** `git revert <merge sha>` on `main` retires the branch as a whole; per step,
  `git revert <step commit>` is independent because no step reuses another's diff. Before this branch, no
  automated test existed to run, so undo is git-only. The backup keys an already-halved device wrote cannot be
  recovered by reverting the code — law 19 says so plainly, and it is why step 2 lands before every other fix.
- **New dependency:** `vitest` (dev, MIT) — named yes: owner, 2026-12-24, recorded above. No runtime dependency
  is added, so the APK's dependency tree is unchanged. No secret, no ADR (law 20 does not reach a dev tool).

## Evidence

Filled in per step as it lands. Law 4: each step's test was run against the unfixed code first and the failing
output is pasted here. Law 3: the gate tail is read by hand, not trusted from an exit code.

### Step 1

`- [x] done in commit` **`test: add vitest and the single report-only gate`** — files: `package.json`,
`package-lock.json`, `vitest.config.ts`, `tools/verify.sh`, `src/testLocalStorage.ts`,
`src/testLocalStorage.test.ts`, `src/time.test.ts`, plus `AGENTS.md` §2/§4/§5/§6 and README Status /
Requirements / §The gate.

Dependency review (law 18): `npm i -D vitest` added **16 packages, 15 MIT + 1 Apache-2.0**
(`expect-type`), all dev-only — `node_modules` is not shipped and `dependencies` is untouched, so the APK tree
does not change. `npm audit` reported **0 vulnerabilities**. `vite` stayed at 8.4.4; vitest 5.1.2 declares
`vite ^6.4.0 || ^7 || ^8` and `node ^22.12 || ^24 || >=26`. Measured on `node v26.15.1`, `npm 12.2.3`.

GREEN, `tools/verify.sh`:

```text
— unit tests
PASS vitest run
       Tests 20 passed (20)
       Test Files 2 passed (2)
— build
PASS vite build
       ✓ built in 293ms
       bundle, raw vs gzip — no budget is pinned, compare by eye:
           298948 B raw      90669 B gzip  assets/index-B5KWNS8S.js
            32764 B raw       6762 B gzip  assets/index-CJWPoSp7.css
             4438 B raw      1307 B gzip  assets/web-B90lzd8T.js
— gate purity
PASS gate wrote nothing
       git status identical before and after
SUMMARY: 9 checks, 0 failure(s)
```

RED before GREEN (law 4), two ways:

1. The runner proved itself while the fixtures were still wrong. Four assertions written from a reading of the
   code failed against the real behaviour, which is how the repo discovered that `dayRangeLabel([1,2,3,4,5])`
   renders **`T2–T6`** (JS day 5 is Friday = "T6"), that `[6,0]` renders **`T7–CN`**, that a 1439-minute lead on
   an 08:00 bloc lands **08:01 the day before** with `crossedMidnight: true`, and that `notificationId(0, 0)` is
   `1000` and does **not** throw. The committed fixtures pin the measured values, not the assumed ones.
2. A deliberate break — `expect(dayLabel(0)).toBe("T9")` in `src/time.test.ts`, then reverted — went red through
   the one-command gate, so the gate reports rather than absorbs a failure:

```text
FAIL vitest run
       exit 1
        Tests 1 failed | 19 passed (20)
            × folds out-of-range days instead of reading undefined 8ms
        FAIL  src/time.test.ts > dayLabel > folds out-of-range days instead of reading undefined
       AssertionError: expected 'CN' to be 'T9' // Object.is equality
SUMMARY: 9 checks, 1 failure(s)
  FAIL vitest run
```

What the gate refuses to do, and why: `npx cap sync android` is **not** in it, because it copies `dist/` into
`android/app/src/main/assets/public` — a gate that rewrites the tree cannot audit it (law 2). The same reasoning
keeps any `--fix` out. `dist/` is gitignored, and the gate's scratch logs live in `mktemp -d`, not in the tree
(law 7).

Law 3, read by hand: the `PASS vitest run` line prints the reporter's own summary text rather than an exit code,
which is why `plain()` strips the ANSI codes before grepping — the first version of the script reported an empty
detail for a run that did pass, and a check that cannot print what it saw is not evidence.

**Law 6 — the gate on a fresh clone.** `git clone` of this repo into a scratch directory outside the tree, then
the gate run twice: once with no `node_modules` (the precondition probe must refuse) and once after `npm ci`.

```text
FAIL dev dependencies installed
       node_modules is incomplete — run npm ci
...
SUMMARY: 9 checks, 0 failure(s)
  PASS node on PATH            PASS tsc --noEmit
  PASS npm on PATH             PASS vitest run
  PASS lockfile committed      PASS vite build
  PASS working tree is repo    PASS gate wrote nothing
gate-exit=0
```

Rough edge recorded rather than hidden: with the dependencies missing, the type-check line prints
`FAIL tsc --noEmit / 0 error line(s), exit 1` — `npx --no-install` fails for want of the binary, so the count is
zero while the exit code is not. The verdict is still red and the precondition line above it says why.

### Step 2

`- [x] done in commit` **`fix(store): stop a corrupt key from being saved over as empty`** — files:
`src/store.ts`, `src/notes.ts`, `src/types.ts`, `src/App.tsx`, `src/store.test.ts`, `src/notes.test.ts`,
`README.md` §Data.

**RED first (law 4).** A throwaway test against the branch's own code, written before any fix, replayed the
mount effect's two lines (`loadItems()` then `saveItems(report.items)`):

```text
RED-PROBE origin=current items=0 key-now=[]
AssertionError: expected '[]' to be '[{"id":"row-1","slotNum' // Object.is equality
Test Files 1 failed (1)   Tests 1 failed (1)
```

The destroyed key is the bug, stated by the code and not by the report. Then the committed fixtures ran red
against the unfixed module: `Test Files 1 failed (1)   Tests 10 failed | 1 passed (11)`.

**The shape of the fix.** `LoadOrigin` gained `corrupt`, so "nothing was stored" and "what was stored cannot be
read" are different answers at the type level. `readStoredArray` returns `{ entries, detail }`; `decodeItems` /
`loadNotes` add a `detail` line per row that refuses the schema, because a silently dropped row is a row the next
auto-save deletes; `archiveCorrupt` copies the exact bytes to `<key>:corrupt:<timestamp>` and returns an existing
archive when the bytes are already parked, so reloads do not stack copies; `autoSaveAllowed(origin)` is the guard
both effects obey, and it also stops the alarm sweep, which would otherwise cancel alerts for items the screen
cannot see. A deliberate act (import, add, edit, delete, toggle) flips the origin back to `current` — the bytes
are safe in the archive by then, so writing what the user now sees is their intent, not an accident.

**GREEN.**

```text
✓ src/testLocalStorage.test.ts (3 tests)
✓ src/notes.test.ts (3 tests)
✓ src/time.test.ts (17 tests)
✓ src/store.test.ts (11 tests)
Test Files  4 passed (4)
     Tests  34 passed (34)
```

`src/store.test.ts:143` pins the guard *and* the bug: with the guard the schedule key keeps its damaged bytes;
calling `saveItems` the way `main` does turns that key into `"[]"`.

**The effect half, in a real browser** (`npm run dev`, Chromium through the in-app browser — jsdom was declined
in step 1, so React is verified where it actually runs). `kronium:v2:items` and `kronium:v1:notes` set to
truncated JSON, then a fresh navigation:

```text
itemsToast: true   "Lịch không đọc được — đã ngừng tự lưu"
                    JSON không parse được (Unterminated string in JSON at position 23 (line 1 column 24)).
                    Bản gốc vẫn ở kronium:v2:items và được sao lưu tại kronium:v2:items:corrupt:1798071961022.
notesToast: true   "Ghi chú không đọc được — đã ngừng tự lưu" (same shape, position 15)
kronium:v2:items                 = [{"id":"row-1","slotNum      ← unchanged after mount
kronium:v1:notes                 = [{"text":"Ôn từ             ← unchanged after mount
archive bytes                    = the same two strings, byte for byte
day list                         = "LỊCH T5 · 0 MỤC", app still interactive
```

Then the un-halt: one item added through the sheet → `kronium:v2:items` holds valid JSON, both archive keys still
hold the original bytes. Reload → the item is still there, no corruption toast, still exactly two archive keys
(no duplicate copies).

**Limits of this evidence.** The screenshot could not be captured: the in-app browser surface reports
`viewport=0x0, visible=false`, so `take_screenshot` and pointer `click` are unavailable here; the interaction was
driven through DOM events instead, which is the same code path but not a finger on glass. `tools/verify.sh` covers
this step in the node environment only. Nothing here was measured on a device — `localStorage` in the Capacitor
WebView is the same Web Storage API but a different process lifetime, which is B1/B2 in the blind-point table.

### Step 3

`- [x] done in commit` **`fix(store): clamp imported timestamps into the range a Date can hold`** — files:
`src/store.ts`, `src/store.test.ts`, `README.md` §Notes.

**RED, measured rather than asserted.** The scratch probe against the unfixed `epochMs`:

```text
RED-PROBE updatedAt=100000000000000000000 date=Invalid Date
AssertionError: expected [Function] to not throw an error but 'RangeError: Invalid time value' was thrown
```

**The crash itself, in the browser.** `kronium:v1:notes` written with `updatedAt: 1e20`, the clamp line
temporarily reverted, then a reload and one tap on **Ghi chú**:

```text
rootChildrenBefore: 1  →  rootChildrenAfter: 0     body text length: 0    notesRendered: false
```

The whole tree is gone, which is the white screen the report described — measured, not inferred. With the clamp
restored, the same bytes produce:

```text
rootChildren: 1        notesRendered: true        "sửa lúc 07:00 17-10"
kronium:v1:notes written back as …"createdAt":8640000000000,"updatedAt":8640000000000…
```

so the bogus value is not only survivable, it is healed on the next save. The trade-off is deliberate: the panel
shows an absurd date the user can see and delete, instead of a dead app that shows nothing.

**The rule.** `epochMs` returns the fallback for `NaN`, `±Infinity`, a non-number and anything ≤ 0, and clamps a
finite number to `MAX_EPOCH_MS` (`8.64e15`, year 275760). `updatedAt = Math.max(updatedAt, createdAt)` needed no
change once both halves are inside the range. Four tests cover it, including one that pushes the value through
`parseImport` and formats the result.

**Audit of the same class, closed rather than assumed.** Only two `Intl` formatters exist in the app: this one and
`src/App.tsx:519`, which receives `Date.now()` and is therefore not reachable from file input. `countdownText`
(src/time.ts:150-160) is integer arithmetic on strings, so an absurd `endsAt` from `readSession`
(src/pomodoro.ts:197) renders a silly countdown but cannot throw — recorded below as a cosmetic candidate, not a
crash.

### Step 4

`- [x] done in commit` **`fix(store): let a backup with no items restore`** — files: `src/store.ts`,
`src/store.test.ts`, `README.md` §Data.

**RED.** Three fixtures written first, all red against the branch:

```text
× round-trips a backup that legitimately holds no items
× reads the notes of a bare `items: []` file instead of stopping at the error
× accepts a bare empty array, the v1 shape
AssertionError: expected 'Không có mục lịch hợp lệ nào trong fi…' to be null
Tests 3 failed | 17 passed (20)
```

**The line that was drawn.** `if (items.length === 0)` collapsed two different facts: the file carried no rows,
and the file carried rows that all failed `coerceItem`. The guard is now `rawItems.length > 0 && items.length === 0`,
so the first restores and the second still errors — an import of all-junk rows would otherwise be a silent wipe,
which is the opposite of what this step is for. `notes` are read on the empty path too, and the step-2 halt is
cleared by the import like any other deliberate act.

**GREEN.** `Tests 20 passed (20)` in `src/store.test.ts`, `Tests 43 passed (43)` across the suite (`tools/verify.sh`
exit 0, `9 checks, 0 failure(s)`), `tsc --noEmit` clean.

**Browser.** One item on the device, then a real `change` event on the hidden file input carrying
`{ app, version: 3, items: [], notes: [one note] }`:

```text
toast:     "Đã import ⏎ 0 mục lịch · 1 ghi chú."
rejected:  false        (no "Import thất bại" toast — src/App.tsx:488 is the branch that would have fired)
kronium:v2:items = []
kronium:v1:notes = [{"id":"z","text":"Ghi chú sống sót",…}]
```

The emptied state survives a reload: the v2 key is present, so `loadItems` answers `current` with `[]` and never
re-seeds — the behaviour README §Data already promised.

### Step 5

`- [x] done in commit` **`fix(store): re-issue a duplicate id instead of hiding a row`** — files: `src/store.ts`,
`src/notes.ts`, `src/store.test.ts`, `src/notes.test.ts`, `README.md` §Data.

**RED.** Four fixtures in `src/store.test.ts` first, three red:

```text
× re-issues a clashing id on import and keeps both rows
× re-issues a clashing note id and says so once
× repairs a stored schedule with one shared id instead of quarantining it
✓ leaves slotNumber alone while re-issuing, because the alarm id is built from it
Tests 3 failed | 21 passed (24)
```

The fourth was green before the fix by construction — `normalizeSlots` reads `slotNumber` and never `id`, which is
the property the repair depends on, so it stays pinned either way. The notes *load* path needed its own red run
after the first cut of this step: with the `loadNotes` repair reverted, `Tests 1 failed | 3 passed (4)` —
`expected 1 to be 2` on the size of the id set.

**The rule.** `dedupeIds` (src/store.ts:207) keeps the first row's id and gives every later clash a fresh `uid()`.
It runs at the four reads where an `id` arrives from outside the app: `decodeItems` (src/store.ts:242),
`parseImport` items (src/store.ts:455), `readNotesField` (src/store.ts:482) and `loadNotes` (src/notes.ts:67) — the
last one was not in the step's file list; the plan named `src/store.ts:83,308`, and `coerceNote` carries the same
`text(raw.id).trim() || uid()` behaviour, so leaving the notes read un-deduped would have kept the symptom for one
of the two lists an `id` keys. Re-issuing is lossless because nothing the user sees and nothing the alarm layer
uses derives from `id`: the notification id is `1000 + slotNumber * 10 + jsDay`.

An import *warns* — `Đã cấp lại N id mục lịch bị trùng nhau.`, one line per list — because the person chose that
file and is owed to know their backup was not clean. A load repairs *silently*, because the bytes were readable;
declaring them `corrupt` would halt the auto-save over a row that is already on screen, which is step 2's penalty
for a different crime.

**GREEN.** 24 tests in `src/store.test.ts`, 4 in `src/notes.test.ts`, `Tests 48 passed (48)` across the suite,
`tools/verify.sh` exit 0 with `9 checks, 0 failure(s)`, `tsc --noEmit` clean.

**Browser.** A real `change` event on the hidden file input with two rows sharing `id: "clash"`:

```text
stored:  [["Mục A",5,"clash"],["Mục B",6,"60d05e"]]
toast:   "Đã cấp lại 1 id mục lịch bị trùng nhau."
after deleting Mục B:  stored = [["Mục A","clash",5]], row list = ["09:00 Mục A Thứ T5"]
```

Two stored notes sharing `id: "dup"` survive a reload as `[["Ghi chú đầu","dup"],["Ghi chú sau","b1f81f57"]]`,
both render, and **Ghim** on the first leaves the second `pinned: false` — the handler matches on
`note.id === id` (src/App.tsx:398), so while the two rows shared an id one click was defined to flip both.

**Limit.** No screenshot: the MCP browser reports a 0×0 viewport, so every line above is `innerText` /
`localStorage` read through DOM scripting, in desktop Chromium, not the Android WebView. The note texts are what the
panel rendered, not what a person saw on a screen.

### Step 6

`- [x] done in commit` **`fix(pomodoro): only offer the early finish while a session runs`** — files:
`src/components/PomodoroPanel.tsx`, `src/App.tsx`, `src/pomodoro.test.ts` (new).

**RED, measured in the running app before the fix.** The panel rendered the button for any live session
(`session && !paused`), so a break carried it too, and clicking it:

```text
kronium:v1:pomodoro before === after        (byte-identical, cycle 1, days {sessions:1, minutes:0})
toast:  "Đã ghi nhận phiên — Phiên tập trung được tính, tới giờ nghỉ."
```

`completeNow` already answered `early: false` for a break (src/pomodoro.ts:148) and only rolled the record
forward; the caller discarded that answer with `completeNow(prev, Date.now()).record` and announced a credit that
never happened. That is the whole defect: a lie about the statistics the user is watching.

**The fix.** The button now needs a running work session (src/components/PomodoroPanel.tsx:166), and
`completeFocus` (src/App.tsx:419) reads the result once and words the toast from `result.early`. During a break the
row keeps only **Tạm dừng**; nothing was lost, because the control that disappeared did nothing.

**Tests.** `src/pomodoro.test.ts` is the first pomodoro file in the suite: 4 tests pinning what the UI is allowed
to claim — an early finish credits the minutes actually run and opens a short break, the fourth session opens the
long one, and *a running break and an idle record both come back `early: false` with the record equal to the
input*. These are pins, not reds: `completeNow` already behaved this way, and the point of the file is that the
toast may no longer assume otherwise. `tsc --noEmit` clean, `Tests 52 passed (52)`, `tools/verify.sh`
`9 checks, 0 failure(s)`.

**Browser, after the fix.**

```text
idle  → Hoàn tất sớm absent
work  → present; click → "Đã ghi nhận phiên", cycle 1, session.phase "short"
break → absent
```

**Limit.** The `else` toast is unreachable from the UI now that the button is gated, and there is no component
test environment (jsdom was declined), so it is proven only by the unit test of `completeNow`, not by a click. The
race that could still reach it — the 1-second tick effect at src/App.tsx:250 flipping the record between render and
click — lands on the `early: true` branch with the pre-tick record, which credits the session that genuinely
expired, so no false claim is made either way.

### Step 7

`- [x] done in commit` **`fix(notifications): let only the newest sync touch the alarm space`** — files:
`src/syncGuard.ts` (new), `src/syncGuard.test.ts` (new), `src/notifications.ts`, `docs/TASKS.md`.

**The race, read off the code.** Every schedule change calls `syncNotifications`, and one call is a
read-modify-write over the whole alarm space: `ensureChannel` → `getPending` → `cancel` → `schedule`
(src/notifications.ts:150-169), four awaits with nothing between them. Two calls that overlap — a save effect
(App.tsx:234) plus the manual **Đồng bộ lại báo thức** (App.tsx:446), or two saves in a row — interleave, and the
one that *started* first can finish last, so its older item list becomes the last writer: rows the user deleted get
re-armed and the rows that replaced them are cancelled by that same sweep.

**RED.** `src/syncGuard.test.ts` first, against a missing module:

```text
Error: Failed to load url ./syncGuard (resolved id: ./syncGuard) in src/syncGuard.test.ts
Test Files  1 failed (1)
```

The suite also carries the control that keeps the green honest: run two of the same deferred jobs with no queue
between them and `state.peak` is **2** — the harness can see an overlap, so "peak is 1" is a result and not an
artifact of a test that cannot fail.

**The fix.** `createSyncGuard` (src/syncGuard.ts:9) numbers each request and chains it on the previous one, so a
run never begins while another holds the state, and a request that was overtaken while it waits returns `null`
instead of replaying work the newer request already covers. `syncNotifications` is now that guard applied to the
unchanged body, renamed `rewriteAlerts` (src/notifications.ts:177); both call sites keep the same
`Promise<string | null>` signature and the same "hint or null" contract, so App.tsx is untouched.

Serialising is what makes the token safe to obey. A token checked between `cancel` and `schedule` would have to
abandon a sweep it had already half-executed — that is no alarms at all — so the guard stops the overlap before it
starts rather than mid-write. Diffing (what T008 is for) is deliberately not reimplemented here; this only fixes
which sync is allowed to write.

**Tests.** 5 in `src/syncGuard.test.ts`: the unguarded control, no overlap (`peak === 1`), an overtaken request
never runs (`calls === 2` for three requests), the newest always runs, and a failing run does not strand the queue
behind it. `Tests 57 passed (57)`, `tsc --noEmit` clean, `tools/verify.sh` `9 checks, 0 failure(s)`.

**Registry.** `docs/TASKS.md:15` — T008's row now carries the acceptance clause this step depends on: the diff path
must keep newest-write-wins. T008 stays `TODO` and its status is untouched; only its description grew.

**Limit.** Nothing here is observable in the browser: `rewriteAlerts` returns at `if (!isNative)`
(src/notifications.ts:151), so on the dev server the guard only ever wraps a no-op. The alarm space itself is
Android-side and unmeasured — B3 in the table below still has to be run on a phone, and step 7 adds one more thing
to read there: after two quick edits, the pending count must match the *newest* list, not the first one.

### Step 8

`- [x] done in commit` **`docs(readme): scope the pomodoro alert to the one entry it arms`** — file: `README.md`
§Pomodoro.

**The claim, measured against the code.** README said "When a session or a break ends the app fires notification
`950` — on Android that happens even with the app closed." There is one id (src/notifications.ts:220) and each arm
cancels it first, then schedules a single entry at the live `endsAt` (src/notifications.ts:247-260), driven by an
effect that only runs while the app is up (src/App.tsx:266-279). So:

- app open → a phase change re-arms `950` for the next phase, and both ends get announced. True.
- app closed → the one entry that was armed fires (with `allowWhileIdle`), and nothing re-arms it, so the break
  that begins after that is silent. The old sentence promised an alert the code cannot produce.

The README now states both halves, keeps the `allowWhileIdle` intent, and labels the Doze delivery as unmeasured
with a pointer to B2.

**Why the doc moved instead of the code.** The owner chose this on 2026-12-24 for step 8: arming the break-end alert
needs a second id or a re-arm from a background task, and neither can be written blind — B1/B2 are unmeasured, and
inventing an alarm id would touch the id invariant this task is guarding. The mechanism stays a candidate row
(`Not in this task`), and the new device observation is B5 below.

**Limit.** Nothing in this step was executed on a device; it is a claim corrected to match the source, plus one row
of what to check on a phone. `tools/verify.sh` is unaffected by prose, and it was run anyway: `9 checks,
0 failure(s)`, `Tests 57 passed (57)`.

### Step 9

Five sub-items, five commits: `b69fb8d` (a), `b1016a7` (b), `a111d89` (c), `3f0f03c` (d), `110b9fd` (e). Each
before-state below was read off `git show main:<file>` or `git show HEAD:<file>` at the time of writing, not from
memory of the plan.

**(a) `fix(ui): stop writing "Thứ T2" for a day label` — `b69fb8d`**

On main `src/time.ts:168` returned `` `Thứ ${dayLabel(start.getDay())}` `` while `DAY_LABELS` already holds the
short weekday names, so the card rendered **"Thứ T3"** — the weekday twice, in the chips' style (`T3`) and the
prose style (`Thứ Ba`) at once, which is the one combination the app never says out loud.
`src/components/NowCard.tsx:131` spelled the same string a second time inside JSX (`· Thứ {dayLabel(…)}`), so the
fix is two files, not one. `grep -n "Thứ" README.md` → no match: no prose depended on the prefix, and no other
on-screen label moved.

RED: `describe("relativeDayLabel")` (src/time.test.ts:77-86) asserted `"CN"` and `"T3"` against main's code and
failed with `"Thứ CN"` / `"Thứ T3"`. One of my own expectations was wrong first: 2026-12-29 is a Tuesday and the
Vietnamese week numbers from Monday = `T2`, so the answer is `T3`, not `T2` — the fixture moved, the code did not.
+1 test: suite 57 → 58.

**(b) `refactor(ui): read the field length limits from store` — `b1016a7`**

`git show main:src/components/ItemSheet.tsx` carried the three caps as literals in four places — `slice(0, 24)` at
:75, `maxLength={120}` at :118, `{24}` at :153, `{500}` at :254 — while the values those inputs feed are clamped by
`MAX_TITLE` / `MAX_NOTE` / `MAX_GROUP` in `src/store.ts:12-14`. The sheet imports them now (ItemSheet.tsx:12,
applied at :76, :119, :154, :255), so a cap can only move in one file. README's schema line names the three limits
and where they live.

**Limit.** Certified by `tsc --noEmit` and the suite only. The rendered `maxlength` attributes were **not** read
back from the DOM: the dev server stopped mid-step (see (d)) and there is no component environment. What the code
proves is that both paths read one number; that the field rejects a 121st character is still a manual check.

**(c) `fix(ui): put the scrim and the status bar on theme tokens` — `a111d89`**

Two off-palette values, both read on main: `index.html:9` shipped `content="#0b0f14"`, which is neither ground in
`src/index.css` (`:4` dark `#0a0e13`, `:35` light `#f1f4f8`) — a hardcode that had already drifted from the token
it describes — and both sheets dimmed the page with `bg-black/65` (ItemSheet.tsx:86, TemplateSheet.tsx:25). The
scrim is a token now, `--color-scrim: rgb(0 0 0 / 0.65)` (src/index.css:15), applied as `bg-scrim`;
`grep -rn "bg-black" src/` returns 0 where main returned 2. The static `#0a0e13` stays as the pre-JS value and App
rewrites the meta from the resolved token whenever the theme changes (src/App.tsx:85-100).

Observed in the dev app while it was still up, dark state: `dataset.theme = "dark"`,
`--color-ground = "#0a0e13"`, `meta[name="theme-color"] = "#0a0e13"`, `body background = rgb(10, 14, 19)` — four
readings agreeing where main had two that could not.

**Limit.** The light-theme value of the meta tag was never observed (that probe was cut short), and the status bar
is drawn by Android, not by a browser: same class as B1/B2, it needs a phone.

**(d) `refactor(app): move toast and pomodoro state into their own hooks` — `3f0f03c`**

The comment at `git show HEAD:src/App.tsx` :184-185 said the attribute "has to be in place before the browser
paints, or a light-theme user gets a frame of the dark ground". No screenshot, no recording and no device backs
that second clause — it restated the mechanism as a measured outcome. It now says the choice is `useLayoutEffect`
and the frame a user would otherwise have seen is unmeasured (src/App.tsx:83-84).

The god component loses both non-schedule concerns: `src/useToasts.ts` (107 lines) owns `GROUP_VISIBLE_LINES = 3`
(:10), the per-card clock map, `armToast`/`pushToast`/`pushToastGroup`/`dismissToast`/`holdToast`/`releaseToast`,
the reap effect and the unmount cleanup; `src/usePomodoro.ts` (94 lines) owns the record state, the three effects
(`rollForward` + toasts, `saveRecord`, `scheduleFocusAlert`/`cancelFocusAlert`) and the six handlers. App.tsx goes
**707 → 553 lines**. Effect bodies moved verbatim, so the storage writes, the re-arm order and the 6 s expiry are
the code that was already running. One behaviour deliberately did move: `startFocus` no longer opens the panel —
showing a sheet is the app's call, not the timer's — and App keeps it as `beginFocus` (src/App.tsx:157) wired to
both entry points (:427, :536), so the header button and the panel button still start a session *and* open it.

No new tests, and that is the honest gap rather than a silent one: these two hooks are React state plus timers,
`vitest` runs in `node`, and `jsdom` was declined by the owner — the gate prints
`GAP  no component/e2e environment` for exactly this change. The substitute is a browser transcript:

```text
start  -> "Tạm dừng" + "Hoàn tất sớm" both rendered
pause  -> "Tiếp tục" rendered, "Hoàn tất sớm" gone
resume -> "Hoàn tất sớm" -> toast "Đã ghi nhận phiên", cycle chip 2/4
stop   -> toast + kronium:v1:pomodoro session: null
tap    -> button.toast-card "Đã lưu" leaves the stack
reload with kronium:v2:items = '[{"id":"a","slotNum' (truncated bytes)
       -> button.toast-card "Lịch không đọc được — đã ngừng tự lưu" / "JSON không parse được …"
       -> kronium:v2:items still the truncated bytes (auto-save halted)
       -> kronium:v2:items:corrupt:1798074071007 reused, no second archive key
```

Two probes in that run read **zero** toast cards, and the cause belongs in the record so nobody chases it as a
regression: `performance.now()` at the read said 7.0 s, 7.5 s and 13.2 s since navigation, and a toast lives
6000 ms — the round trip was slower than the card. Read a toast in the same round trip as the navigation and quote
its `ageMs` beside the finding.

**(e) `ci(workflows): run the gate on pull requests` — `110b9fd`**

`.github/workflows/build-apk.yml:3-8` fires on `push` to `main` and by hand only, so the gate step 1 built had no
runner attached to a PR: this branch, the one under review, had never been gated by anything but my own shell.

`gate.yml` runs `npm ci` → `bash tools/verify.sh` on `pull_request` into `main` and on `push` to `main`, with
`permissions: contents: read`, `timeout-minutes: 10`, `cancel-in-progress`, and `node-version: 24` to match
build-apk.yml so the two jobs cannot disagree about the toolchain. `npm ci` is not `--omit=dev`: tsc, vitest and
vite are the checks. `tools/verify.sh:7` resolves its own root (`cd "$(dirname "$0")/.."`), and the two paths it
writes (`dist/`, a `mktemp -d` log dir) are ignored, so the purity check holds on a runner.

What was actually run here:
- YAML parses (`python3` + PyYAML): `triggers: ['pull_request', 'push', 'workflow_dispatch']`, 4 steps.
- The job is one command, so the command was probed red. A temporary `src/__redprobe.ts` holding
  `const broken: number = "not a number"` produced `exit=1`, `FAIL tsc --noEmit`,
  `SUMMARY: 9 checks, 1 failure(s)`; the file was deleted and `git status` returned to its prior list. Without that
  non-zero exit the check would be decoration.
- Actions is alive on this repo: `gh run list -L 5` shows the last four `main` pushes succeeded in 1m20s–1m31s, and
  a `workflow_dispatch` run landed on `fix/t006-toast-swipe-dismiss`, so a branch can really be gated here.

**Executed.** Every push to the PR fires it, and it has: three runs so far, all green in 17-20s
(`51499669278`, `51499849557`, `51500038879`), the last one covering the head at the time of writing —
`Tests 58 passed (58)`, `Test Files 6 passed (6)`, `SUMMARY: 9 checks, 0 failure(s)`, and the four `GAP` lines
printed on the runner too ([run log](https://github.com/Duzng510/kronium/actions/runs/51500038879)). So the trigger
is proven to fire and the gate is proven portable outside my shell; what is *not* proven is that a red tree reddens
the job — that was probed locally, by exit code only. This doc line adds a fourth run, which will report its own
verdict on the PR.

## Blind points that must be measured on a device

None of these were observed. Each row is the command to run and the screen to read, not a claim.

| # | Unknown | How to measure | What to write here |
| --- | --- | --- | --- |
| B1 | Capacitor 9 hardware Back while a sheet is open. The repo has no `@capacitor/app` and no `backButton` listener; the sheets are `div fixed inset-0` with no `role="dialog"`, and only `NotesPanel`/`PomodoroPanel` cover the screen, so Back is not proven to close anything. | Build the APK from this branch's CI run, install, open *Sửa mục lịch*, press Back. | Whether the sheet closed, the app minimised, or the form was discarded silently. |
| B2 | Doze / exact-alarm delivery at `at`. | Set one item to remind 1 minute out, lock the screen, wait past it with App info → Pin → Unrestricted **off**, then repeat with it **on**. | Wall-clock time the shade entry appeared vs the planned minute. |
| B3 | `LocalNotifications.schedule` with a duplicate id (reachable after step 5 only for ids < 1000; the schedule sweep is unchanged). Step 7 also needs the overlap checked here: two edits in quick succession must leave the alarms matching the **second** list. | Apply both templates twice, then `Đồng bộ lại báo thức` and check pending count; then toggle two items back to back and re-count. | Whether pending entries equal the deduped id count, and whether they match the newest list rather than the first. |
| B4 | The `RangeError` in step 3 was reproduced in Node and in a desktop browser from the real import path; it is **not** yet observed on the Android WebView. | Import `{"app":"kronium","version":3,"items":[],"notes":[{"id":"a","text":"x","createdAt":1000,"updatedAt":1e20}]}` on the phone, open **Ghi chú**. | Whether the panel renders before this fix (the web result was a blank screen). |
| B5 | After step 8 README says a closed app announces the session end but not the break end. That is read off src/notifications.ts:247-260 and src/App.tsx:266-279 — one id, cancelled and re-armed only while the app runs — and has never been observed. | Start a 15-minute session, swipe the app away before it ends, keep the phone locked, then wait past the session end and past the break end. | Whether an alert appeared at the session end, and whether any second alert appeared at the break end. |

## Not in this task

Candidates for the next rows, found while working:

- `kronium:v1:pomodoro` carries the step-2 defect exactly: `parseRecord` (src/pomodoro.ts:209-235) answers an
  unparseable value with `emptyRecord()`, and the effect at src/App.tsx:262 (`saveRecord`) writes on mount, so a
  damaged stats key is rewritten empty. The machinery from step 2 covers it in a few lines, but a session record is
  an object, not an array, so `readStoredArray` does not apply unchanged — it needs its own read, not a bolt-on.
- `readSession` (src/pomodoro.ts:197) accepts any finite `endsAt`, so an imported `1e20` makes the panel read a
  countdown of millions of years. It cannot throw and it self-corrects on the next `rollForward`, so it is cosmetic
  — worth a clamp with the same bound if anyone opens a pomodoro-hardening row.
- Arm the break-end alert for a closed app (a second id, or a re-arm from a background task) — step 8 corrected the
  README to the one-entry reality instead; the mechanism still needs B1/B2/B5 conditions to verify.
- T008: diff-based `syncNotifications`; step 7's acceptance criterion is now written into its registry line.
- Split the remaining `App.tsx` bodies (`useSchedule`, `useNotes`, `useImportExport`) once a component test
  environment exists.
- A linter (`eslint`/`oxlint`) and a bundle-size budget: both are `UI app (web)` profile minimums that this
  repo does not have yet; `tools/verify.sh` reports them as gaps rather than pretending they pass.

## Close-out

**The gate's own tail** — `bash tools/verify.sh`, exit code `0`, run with the code in its shipped state. The doc
lines that came after that run are markdown, which no check in the gate reads, so this is the branch's verdict:

```text
SUMMARY: 9 checks, 0 failure(s)
  PASS node on PATH
  PASS npm on PATH
  PASS lockfile committed (law 18)
  PASS dev dependencies installed
  PASS working tree is this repo
  PASS tsc --noEmit
  PASS vitest run
  PASS vite build
  PASS gate wrote nothing
```

plus the four `GAP` lines it prints (no linter, no component/e2e environment, no device smoke, no bundle-size
budget). Same run's bundle, for a human to compare since no budget is pinned: `302092 B raw / 91758 B gzip` for
`assets/index-*.js`, `32852 / 6789` for the CSS, `4438 / 1304` for `assets/web-*.js`.

**Tests before → after.** Before this task: **0 files, 0 tests, no runner at all**
(`git ls-tree -r --name-only main | grep -c '\.test\.ts$'` → 0; step 1 is what added vitest). After: **6 files,
58 tests** — `store` 24, `time` 18, `syncGuard` 5, `notes` 4, `pomodoro` 4, `testLocalStorage` 3. The chain across
the steps, each recorded in its own block: 20 → 43 → 48 → 52 → 57 → 58.

**Clean clone (law 6).** `git clone --branch fix/t009-data-integrity-and-gate` into a temp dir → `npm ci` →
`bash tools/verify.sh` → exit `0`, `Tests 58 passed (58)`, `Test Files 6 passed (6)`, `SUMMARY: 9 checks,
0 failure(s)`, `PASS gate wrote nothing`. Nothing in the gate depends on my working tree.

**Blind points.** B1-B5 in the table above all carry a command and the screen to read, and none of them carries an
observation: no device or emulator was touched in this task, which is why AGENTS.md §6 still lists the `Mobile`
minimum as open.

**Registry and handoff.** When this branch landed, `docs/TASKS.md` held the T009 row at `DOING` on purpose: by law 1
and law 10 the owner merges and flips, and this branch did neither. The owner merged PR #9 at `3ce986e` on
2026-12-24 and ordered the flip on 2026-12-25, so the row now reads `DONE` citing that sha. T008's row still carries
the acceptance clause step 7 grew into it and stays `TODO`: the diff-based sync it asks for was deliberately not
implemented here.

**Branch and PR.** **PR #9** → [https://github.com/Duzng510/kronium/pull/9](https://github.com/Duzng510/kronium/pull/9),
carried by `fix/t009-data-integrity-and-gate` (cut from `main` @ `8b764a5`, `git merge-base main HEAD`): one commit
per step, plus these close-out doc lines. The PR body carried the test count before/after and the unproven list.
`docs/superpowers/` was left untracked and unstaged, as briefed — the design spec inside it got its own branch and
PR (#10) on 2026-12-25. The merged branch is deleted at both ends, so the tree link above would 404: the commits
survive inside `main` @ `3ce986e`, whose second parent is `c0e6d34`.

## Done when

- [x] Every step above is ticked with its own commit and its own evidence block.
- [x] `tools/verify.sh` is green on a clean clone (law 6) and its tail is pasted here.
- [x] Test count before/after is recorded in the PR body.
- [x] The blind points (five by the time step 8 added one) each have a written observation or an explicit
  "not measured" with the recipe above.
- [x] Branch pushed, one PR open — **PR #9 merged at `3ce986e`**, and the row left `DOING` for the owner to move
  (law 1, law 10), which they ordered on 2026-12-25; the `DONE` citation lives in the header above.
