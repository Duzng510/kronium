# T010: Carry the pomodoro statistics in one v4 backup file

- **Status:** REVIEW
- **Branch:** `feat/t010-blob-v4` **Profile:** `UI app (web)` **Depends:** T009 (the gate and `vitest` it added)
- **PR:** [PR #13](https://github.com/Duzng510/kronium/pull/13) — [PR #11](https://github.com/Duzng510/kronium/pull/11)
  carried the same commit first and was closed when its base branch was deleted after #10 merged
- **Landed:** `main` @ `f10a66a` (PR #13, merged 2026-12-25; second parent `4cb1a0a`, the branch tip)
- **Agent scope:** may push the branch and open the PR; the merge and the row's status stayed the owner's. The
  status is written by its own commit on the sweep branch `docs/t009-done-flip`, never inside this PR, because a
  landing citation only becomes true after the merge.

Merged but not closed, on T006's footing: the row cites its landing sha and still waits for one thumb on one phone,
which is what the `REVIEW` below means.

Carved out of `docs/cloud-backup-design` @ `59bac3c` as a stack, a shape this task later proved **unnecessary**:
`59bac3c` adds one markdown file and touches neither `README.md` nor `docs/TASKS.md`, so once the spec merged as
#10 @ `a0b2fb2` the work went to `main` on its own through #13. The branch is deleted at both ends; the commits
survive inside the merge.

## Goal

`version: 3` exported `items` and `notes` and nothing else, so a phone lost 60 days of focus statistics the moment
it was replaced, and the cloud snapshot the design was locked around had no pomodoro to upload. The file becomes
`version: 4` and carries a `{ cycle, presetMinutes, days }` block, while the running session stays on the device.

## Out of scope

- **The cloud itself.** `src/cloud.ts`, `src/cloudSupabase.ts`, the migration and the RLS grants are the next rows.
- **Applying a restored block in the UI.** `parseImport` returns `pomodoro`, and `handleImportFile` does not read it
  yet: `usePomodoro` (src/usePomodoro.ts:16-24) exposes no whole-record setter, and the merge rule the setter needs
  — live session wins, `days` replaced — is law K-D, which belongs with `mergeRestored` in the UI row. Importing a
  v4 file today restores the schedule and the notes and leaves the statistics on the device untouched. This is a
  staged delivery, not an oversight, and README says so in the same terms.
- **Theme in the file.** Backlog item 2 of 2026-12-22 asked for `kronium:v1:theme` too; decision D5 of the design
  killed it (theme stays device-local, never uploaded). The pomodoro half of that item is what landed here.

## Plan (running record: steps 1-6 land as one commit, because a signature change owns its call sites)

- [x] **1.** `src/types.ts` — `PomodoroBlob`, three fields, no `session`.
- [x] **2.** `src/pomodoro.ts` — `pomodoroForBlob()` as the only writer of the block; `pomodoroFromBlob()` as the
  reader. The day-stat clamp moved out of `parseRecord` into `dayStatsFrom()`, so a restored file and a stored key
  are coerced by one implementation instead of two that happen to agree.
- [x] **3.** `src/store.ts` — `EXPORT_VERSION` 3 → 4, `buildBlob(items, notes, pomodoro)` and `serializeState` with
  the same third argument, `ImportResult.pomodoro`, and `readPomodoroField` inside `parseImport`.
- [x] **4.** Key **absent, never null**: `buildBlob` omits `pomodoro` when there is no record, because an explicit
  null passes a key-exists check and fails a type check, which would turn "this file says nothing" into a rejected
  row later.
- [x] **5.** Spec §4.1 route (a) — runtime import specifiers in `src/store.ts` carry `.ts`,
  `allowImportingTsExtensions` is on in `tsconfig.json`. Measured: `node --input-type=module -e
  'await import("./src/store.ts")'`, which the spec recorded as `ERR_MODULE_NOT_FOUND`, now resolves.
- [x] **6.** Call-site sweep, which the signature change makes part of this task: `src/App.tsx` export,
  `src/store.test.ts`.
- [x] **7.** `tools/cloud-laws.mjs` (committed, `npm run check:cloud`, run by `tools/verify.sh`) with K-A + K-B and a
  mutation proof per law; `tools/blob-size.mjs` moved in from the lost `/tmp` script.
- [x] **8.** README Data + Pomodoro + gate sections, AGENTS.md §2/§4/§5, this doc, the registry row.

## Risk and rollback

- Irreversible steps: none. No storage key changed and nothing was rewritten on disk — `loadItems` and
  `kronium:v1:pomodoro` are untouched. A `version: 4` file is still readable by nothing older than this build, but
  an older app build never reads a file it did not write: **files exported by this build are `version: 4` and an
  older installed build refuses unknown versions rather than losing data** — it warns and imports what it knows.
- Undo: `git revert` of the branch's commits; no migration to roll back.
- New dependency, secret or ADR needed: none. `tools/cloud-laws.mjs` is a convention change (spec §4.1, D8) and is
  recorded in AGENTS.md §4 rather than in `docs/adr/`, which this repo does not have.

## Evidence

- RED before GREEN: the pre-change tree is `git show main:src/store.ts` — `ImportResult` (line 397) has no
  `pomodoro` member and `serializeState` (line 383) takes two arguments, so no path could carry the statistics out
  of the device. Non-vacuity of every new assertion is the mutation table: `node tools/cloud-laws.mjs` re-runs the
  whole matrix against a throwaway copy of `src/` with one line changed, outside the repo, and each of the six
  mutants turns at least one assertion red. A mutant whose pattern no longer matches is reported as `FAIL`
  ("the mutant is dead, not the law") rather than passing silently.
- Gate output on this tree, `tools/verify.sh` on `feat/t010-blob-v4` @ `59bac3c`, exit 0 — the `cloud laws` line is
  the new step this task adds:

  ```text
  git: feat/t010-blob-v4 @ 59bac3c
  …
  — unit tests
  PASS vitest run
           Tests 58 passed (58)
           Test Files 6 passed (6)

  — cloud laws (tools/cloud-laws.mjs)
  PASS cloud laws
         PASS=46 FAIL=0

  — build
  PASS vite build
         ✓ built in 308ms
  …
  — gate purity
  PASS gate wrote nothing
         git status identical before and after

  SUMMARY: 10 checks, 0 failure(s)
  ```

  The four `GAP` lines the gate still prints (no linter, no component/e2e environment, no device smoke, no
  bundle-size budget) are unchanged by this task and are recorded in AGENTS.md §4.
- A harness bug this task found and fixed, because a law that fails at random is worse than no law: **the
  whitespace assertion was flaky, 2 reds in 20 runs.** `deepEqual(JSON.parse(serializeState(...)),
  JSON.parse(JSON.stringify(buildBlob(...))))` built the blob **twice**, and `exportedAt` is stamped inside the
  call, so the two encodings could differ by nothing but their own timestamp whenever the two calls straddled a
  millisecond boundary. The assertion now encodes **one** blob two ways, which is the claim it meant to make
  ("whitespace carries no meaning"). The same double-stamp risk at `exportedAt is an ISO stamp` was closed the same
  way, and because that rewrite moved `serializeState`'s indentation out of the comparison, one new law puts it
  back: `serializeState is the two-space indented form`. `tools/cloud-laws.mjs` then ran **30 times with 0 reds**
  (`PASS=46 FAIL=0` every time, 18 K-A + 22 K-B + 6 mutants).
- Measured bytes, `node tools/blob-size.mjs`, minified, Vietnamese filler at the `src/store.ts` field ceilings:
  envelope `91 B`, `+ 52 B` for an empty pomodoro block (`143 B` total, which is the number the design §2.3 quoted),
  `+ 1 068 B` per item at the ceiling, `+ 243.7 B` per template-like item, `+ 756 B` per note at the ceiling,
  `+ 41.4 B` per day stat. The shipped shape — 24 blocs, 5 notes, 60 stats — is `12 254 B` minified / `18 693 B`
  indented, i.e. **2.34% of the 524 288 B ceiling**.
- Correction this task owes the design: §2.3 quoted `+857 B/item` and `+621 B/note`, which fit inside a
  `/tmp` script that no longer exists. Re-measured at the same ceilings with diacritic-bearing text the ceiling is
  actually enforced against, the worst case is **488 items** that still fit rather than ~608, and **2 140**
  template-like items rather than ~1 925. The conclusion holds with more margin on the realistic side and less on
  the pathological side; no device schedule gets near either.
- Manual check, if any: none yet. Nothing here was clicked in a browser or on a phone — the export button was only
  re-wired to pass the record it already holds. Recipe for the owner: run a session or two so the statistics are
  non-empty, **Cài đặt → Xuất JSON**, then grep the file for `"pomodoro"`. Expected: a block with `cycle`,
  `presetMinutes`, `days`, and no `"session"`, `"endsAt"` or `"lengthMinutes"` anywhere in the file.

## Done when

- [x] K-A + K-B green with `PASS=46 FAIL=0` and no red in 30 consecutive runs.
- [x] `tools/verify.sh` green including the new cloud-law step (`10 checks, 0 failure(s)`).
- [x] README and AGENTS.md agree with the tree.
- [x] Branch pushed, one PR open → **PR #13 merged at `f10a66a`**, and the row cites it. AGENTS.md §3 *requires* a
  citation only of a `DONE` row; T006 and T007 are the precedent for a `REVIEW` row carrying its merge sha anyway.
- [ ] **Not met, and named rather than buried:** nobody has read a `version: 4` file off a real device. That is the
  box holding the row at `REVIEW` instead of `DONE`, exactly where T001, T003, T004, T005, T006 and T007 sit — the
  merge sha records where the code landed, not where the feature was proven. Recipe in the Evidence section above:
  run a session or two, **Cài đặt → Xuất JSON**, grep for `"pomodoro"`, expect `cycle` / `presetMinutes` / `days` and
  no `"session"`, `"endsAt"` or `"lengthMinutes"` anywhere in the file.
