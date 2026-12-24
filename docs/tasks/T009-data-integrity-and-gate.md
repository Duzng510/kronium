# T009: Stop data loss on corrupt storage, close import/export and pomodoro defects, build the first gate

- **Status:** DOING
- **Branch:** `fix/t009-data-integrity-and-gate`, cut from `main` @ `8b764a5`
  **Profile:** `Mobile` (`android/`, Capacitor) + `UI app (web)` (`src/`) — **Depends:** none; T008 owns the
  diff-based notification sync this task deliberately does not re-implement
- **PR:** open at the end of this doc (law 10: the agent's line is the PR, the owner merges)
- **Agent scope:** may push this branch and open the PR; may **not** merge, may not flip the row `DONE`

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

- [ ] **1.** Verification foundation: `vitest` devDependency, `src/testLocalStorage.ts`, the first tests,
  `tools/verify.sh` as the single report-only gate, and the gap lines in `AGENTS.md` §4/§6 and README §The gate
  updated to match. Files: `package.json`, `package-lock.json`, `vite.config.ts`, `tools/verify.sh`, `src/*.test.ts`.
- [ ] **2.** `src/store.ts:150-163,254-255`, `src/notes.ts:42-44`, `src/App.tsx:218-231`: tell *empty* apart
  from *corrupt*. On corrupt: keep the original bytes in a `:corrupt:<ts>` backup key, do not auto-save, do not
  sweep alarms, toast the user, and leave import as the way back.
- [ ] **3.** `src/store.ts:211-213`: clamp `epochMs` to `Date`'s representable range and reject non-finite, so
  an imported `updatedAt: 1e20` cannot reach `Intl.DateTimeFormat.prototype.format` (measured: it throws
  `RangeError: Invalid time value`).
- [ ] **4.** `src/store.ts:343-345`: a schema-correct backup with `items: []` is legal (README already says
  emptying the list is legal); report an error only when the field is missing, is not an array, or every entry
  was rejected. `notes` must still be read.
- [ ] **5.** `src/store.ts:83,231`: deduplicate `id` on load and on import — `coerceItem` keeps whatever id the
  file carried and `normalizeSlots` only repairs `slotNumber`, so two rows with one id survive together and
  `App.tsx:309-313`, `ItemRow` `key` and toggle/delete all hit both rows.
- [ ] **6.** `src/components/PomodoroPanel.tsx:156-173`, `src/App.tsx:393-396`: "Hoàn tất sớm" only exists
  during `phase === "work"`, and the toast reports what `completeNow` actually did instead of always claiming a
  session was credited.
- [ ] **7.** `src/App.tsx:218-227` + `src/notifications.ts:149-169`: two overlapping syncs can leave an alarm
  for an entry the user switched off. Cheapest fix only — a generation token that blocks a superseded
  `schedule()` — and the finding is appended to T008's existing registry line as an acceptance criterion.
- [ ] **8.** `README.md:145-146`: the background-alert claim is corrected to the one-notification reality.
- [ ] **9.** UI and docs sweep, one commit each: (a) `Thứ {dayLabel}` renders "Thứ T2"/"Thứ CN";
  (b) `ItemSheet.tsx:75,118,153,254` hardcodes 24/120/500 that `store.ts` owns; (c) `index.html:9`
  `theme-color` matches no token and the sheets use `bg-black/65` outside the palette; (d) `App.tsx:182-183`
  comment overclaims and the 668-line component loses `useToasts`/`usePomodoro`; (e) `build-apk.yml:3-7`
  ignores PRs entirely, so nothing runs on the branch under review.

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

### Step 2

### Step 3

### Step 4

### Step 5

### Step 6

### Step 7

### Step 8

### Step 9

## Blind points that must be measured on a device

None of these were observed. Each row is the command to run and the screen to read, not a claim.

| # | Unknown | How to measure | What to write here |
| --- | --- | --- | --- |
| B1 | Capacitor 9 hardware Back while a sheet is open. The repo has no `@capacitor/app` and no `backButton` listener; the sheets are `div fixed inset-0` with no `role="dialog"`, and only `NotesPanel`/`PomodoroPanel` cover the screen, so Back is not proven to close anything. | Build the APK from this branch's CI run, install, open *Sửa mục lịch*, press Back. | Whether the sheet closed, the app minimised, or the form was discarded silently. |
| B2 | Doze / exact-alarm delivery at `at`. | Set one item to remind 1 minute out, lock the screen, wait past it with App info → Pin → Unrestricted **off**, then repeat with it **on**. | Wall-clock time the shade entry appeared vs the planned minute. |
| B3 | `LocalNotifications.schedule` with a duplicate id (reachable after step 5 only for ids < 1000; the schedule sweep is unchanged). | Apply both templates twice, then `Đồng bộ lại báo thức` and check pending count. | Whether pending entries equal the deduped id count. |
| B4 | The `RangeError` in step 3 was reproduced in Node and in a desktop browser from the real import path; it is **not** yet observed on the Android WebView. | Import `{"app":"kronium","version":3,"items":[],"notes":[{"id":"a","text":"x","createdAt":1000,"updatedAt":1e20}]}` on the phone, open **Ghi chú**. | Whether the panel renders before this fix (the web result was a blank screen). |

## Not in this task

Candidates for the next rows, found while working:

- Arm the break-end alert (or drop the two-phase background claim) — needs B1/B2 conditions to verify.
- T008: diff-based `syncNotifications`; step 7's acceptance criterion is now written into its registry line.
- Split the remaining `App.tsx` bodies (`useSchedule`, `useNotes`, `useImportExport`) once a component test
  environment exists.
- A linter (`eslint`/`oxlint`) and a bundle-size budget: both are `UI app (web)` profile minimums that this
  repo does not have yet; `tools/verify.sh` reports them as gaps rather than pretending they pass.

## Done when

- [ ] Every step above is ticked with its own commit and its own evidence block.
- [ ] `tools/verify.sh` is green on a clean clone (law 6) and its tail is pasted here.
- [ ] Test count before/after is recorded in the PR body.
- [ ] The four blind points have a written observation or an explicit "not measured" with the recipe above.
- [ ] Branch pushed, one PR open, row left at `DOING` for the owner to move (law 1, law 10).
