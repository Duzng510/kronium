# Task registry

`ID | Task | Status | Branch | Doc | Depends` — Status is `TODO | DOING | REVIEW | DONE`.
One row = one task = one branch = one PR. A `DONE` row must point at `main` @ `<merge sha>`.

| ID   | Task                                                        | Status  | Branch                            | Doc                                            | Depends |
| ---- | ----------------------------------------------------------- | ------- | --------------------------------- | ---------------------------------------------- | ------- |
| T001 | Re-skin the visual system, add subject colors/labels and a pomodoro | REVIEW  | `feat/t001-ui-refresh-pomodoro`   | [T001](tasks/T001-ui-refresh-pomodoro.md)      | —       |
| T002 | Port repo text (code comments, docs, CI) to English; UI stays Vietnamese | DONE    | `docs/t002-english-port`          | [T002](tasks/T002-english-port.md)             | —       |
| T003 | Add a light theme with an Auto/Sáng/Tối switch             | REVIEW  | `feat/t003-light-theme`           | [T003](tasks/T003-light-theme.md)              | —       |
| T004 | Add schedule templates (Sinh viên / Người đi làm) that append into the current plan | REVIEW | `feat/t004-schedule-templates` | [T004](tasks/T004-schedule-templates.md) | — |
| T005 | Add a side notes panel, exported with the schedule in one v3 JSON file | REVIEW | `feat/t005-notes` | [T005](tasks/T005-notes.md) | T004 (git only) |
| T006 | Swipe to dismiss in-app toasts; group repeated warnings into one card | REVIEW | `fix/t006-toast-swipe-dismiss` | [T006](tasks/T006-toast-swipe-dismiss.md) | — |
| T007 | Make the two schedule templates twelve full-week blocs with a part-of-day preview | REVIEW | `feat/t007-template-full-week` | [T007](tasks/T007-template-full-week.md) | T004 |
| T008 | Sync notifications by diff instead of cancelling and rescheduling every entry; the diff path must keep newest-write-wins, i.e. a sync overtaken while it waits never writes (src/syncGuard.ts, T009 step 7) | TODO | — | — | T007 (git only) |
| T009 | Stop data loss on corrupt storage, close the import/export and pomodoro defects, build the first gate | DONE | `fix/t009-data-integrity-and-gate` | [T009](tasks/T009-data-integrity-and-gate.md) | T008 (shares the finding, not the code) |
| T010 | Grow the export blob to `version: 4` so the pomodoro statistics travel, with the cloud laws committed | REVIEW | `feat/t010-blob-v4` | [T010](tasks/T010-blob-v4.md) | T009 (the gate runs the laws) |
| T011 | Build the account UI — Google plus email/password sign-in and sign-up — against an in-memory adapter, with the auth seam widened to carry it | REVIEW | `feat/t011-auth-ui` | [T011](tasks/T011-auth-ui.md) | T010 (shares `tools/cloud-laws.mjs`) |

PRs: <https://github.com/Duzng510/kronium/pull/1>, <https://github.com/Duzng510/kronium/pull/2>,
<https://github.com/Duzng510/kronium/pull/3>, <https://github.com/Duzng510/kronium/pull/4>,
<https://github.com/Duzng510/kronium/pull/5>, <https://github.com/Duzng510/kronium/pull/6>,
<https://github.com/Duzng510/kronium/pull/7> — all merged.
PR #8 (`fix/ui-truncation-density`, this branch) is the day-list polish the owner asked for on 2026-12-23. It
carries no row above by the owner's instruction: one row = one task is the registry rule, and this is not a task.

T002 landed on `main` @ `5df25477eefc4e6bcef44bb8496593b7466e3092` (PR #2, merged 2026-12-20). PR #1 is
merged at `c068270` while T001 still reads `REVIEW` — its row stays open on purpose, because the task owes
an on-device confirmation of background notifications before it can be closed.

T003 is open as PR #3 on `feat/t003-light-theme`; its row stays `REVIEW` because the task still owes an
on-device look at the light theme, so it cannot cite a merge sha yet.

T004 is open as PR #4 on `feat/t004-schedule-templates`: the gate, the 159-assertion law script and a live
browser pass are recorded in its doc, but its row stays `REVIEW` because the sheet has not been seen on a phone
and an added row has not been confirmed to alarm. Merging is the owner's call.

T005 is open as PR #5, stacked on the T004 branch rather than on `main` — both tasks touch `src/store.ts` and
this registry and T004 is still unmerged, so `feat/t005-notes` carries T004's commits underneath its own and its
row appears only there. Merging #4 first shrinks PR #5 to its own commit. Its row stays `REVIEW` for the same
reason: the gate, 195 law assertions with all 15 mutations caught and a live browser pass are recorded in its
doc, but the panel has not been seen on a phone.

T006 landed on `main` @ `6fd0402` (PR #6, merged 2026-12-23) and its row stays `REVIEW` on the same footing as
T001's: the gate, 198 law assertions with 42 mutants killed and a pointer-event pass in the dev browser are
recorded in its doc, but what it still owes is a real thumb on a real phone. The second half of the same owner
request — fuller, whole-week schedule templates — was deliberately kept off that branch so a template rewrite
could not hide a gesture regression. That half is T007, and its spec is now confirmed: the two 12-bloc tables and
the 63 armed alerts they produce (9 armed blocs × 7 days, since `enabled: false` blocs never reach
`buildScheduledNotifications`). Whether that many entries survive the current `syncNotifications` sweep is T008.

T007 landed on `main` @ `0bbd524` (PR #7, merged 2026-12-23). Its twelve-bloc tables and the **63-armed-entry**
reading were confirmed in chat before any code was written, which is why the branch carries no change to
`src/notifications.ts`: the templates arm 5 student + 4 worker blocs and every bloc repeats on all 7 days, so
`5 + 4` × 7 = 63 pending notifications, matching the 9/11/10/11/10/11/9 a-day budget. An earlier draft of this row
said 168, which counted all 24 blocs and ignored `buildScheduledNotifications` skipping `enabled: false`
(`src/notifications.ts:124`). `main` @ `6fd0402` was merged into the branch before landing: the two sides touched
`README.md` and this table only, so the conflict was textual and no T006 gesture code was rewritten.

The row stays `REVIEW` on T001's footing — merged, but not closed. The owner ran a build of it on a phone on
2026-12-23 and reported the day list working, which retires "the sheet has never been seen on a device". What is
still owed is one armed template bloc confirmed to actually fire there, and the preview sheet's scroll geometry.

T008 exists because measuring T007's alarm budget surfaced a cost that is not T007's to fix: `syncNotifications`
cancels every scheduled entry and re-schedules the whole list on each save, and Capacitor's
`NotificationStorage.deleteNotification` opens its own editor and `apply()` per id (`NotificationStorage.kt:77-81`)
while `LocalNotificationManager` loops the array per notification (`:384-397` cancel, `:131-141` schedule). On a
fresh install with both templates applied that is **71 pending entries** — the 63 above plus 8 from the seed list
(3 + 5 days, the third seed is unarmed) — so a full sweep touches roughly 71 entries and writes the preference file
once per id, all on the bridge's single handler thread. This row once read "176 pending entries / ~1,750 framework
calls", which counted every bloc as armed; the numbers are corrected here and T008's own acceptance counts **the
ids handed to `cancel` and `schedule`** rather than a static call estimate. The fix is to send only the delta,
which changes notification code and deserves its own gate.

T009 was registered `DOING` on `fix/t009-data-integrity-and-gate` while it built the repo's first gate, which every
later branch now cites. It exists because
`src/store.ts:161-163` turns unreadable storage into `[]` and `src/App.tsx:218-227` then writes that `[]` back on
mount, which is the whole schedule plus its alarms gone with no copy left; the import path carries four smaller
versions of the same trust failure. Step 1 of that doc adds `vitest` (dev-only, named yes from the owner on
2026-12-24) and `tools/verify.sh`, which is what AGENTS.md §4 and §6 recorded as missing.

T009 **landed**: PR #9 merged into `main` @ `3ce986e` (2026-12-24), and the owner ordered the row flip on
2026-12-25, which is what this paragraph and the `DONE` above record. The gate it built is the single verdict every
later branch cites — T010's PR ran on it. What the task did *not* close is the `Mobile` profile minimum: no
device-or-emulator smoke was run inside it, so AGENTS.md §6 keeps that gap open and the blind points B1-B5 stay
written with their recipes in the task doc.

T010 was registered `DOING` on `feat/t010-blob-v4`, which began life **stacked** on `docs/cloud-backup-design` @
`59bac3c` — a stacking this registry justified wrongly at the time ("both touch `README.md` and this registry"):
measured now, `59bac3c` adds one markdown file and touches neither, so #13 landed on `main` directly once the spec
merged as #10 @ `a0b2fb2`. The change itself: `EXPORT_VERSION` 3 → 4, one new `pomodoro` block in the export file,
the running session never serialized, and the laws pinned as `tools/cloud-laws.mjs` (`npm run check:cloud`, and a
step of the gate) — 18 K-A + 22 K-B assertions with 6 mutants, each of which turns the matrix red. It stops short of
the restore side on purpose: `parseImport` now answers with `pomodoro`, but the import button does not yet write it
back, because that needs `usePomodoro` to gain a setter and the merge rule (spec law K-D) to be decided, which
belongs to the UI row.

PR #13 merged that work into `main` @ `f10a66a` on 2026-12-25 (second parent `4cb1a0a`, the branch tip). The row
reads `REVIEW`, not `DONE`, on T006's footing: the merge is cited, but nobody has read a `version: 4` file off a
phone, and that look is what separates `REVIEW` from `DONE` for T001, T003, T004, T005, T006 and T007. The flip
briefly said `DONE` on an explicit order the same morning and was corrected to the convention within the same
sweep, so the registry cannot show a status whose own doc lists an unticked box. Both flips landed in one branch,
`docs/t009-done-flip`, batch-dated **2026-12-25**, rather than inside either feature PR: a landing citation only
becomes writable after the owner's merge, which is the whole reason the sweep is a branch of its own.

T011 exists because the owner asked, on 2026-12-25, for the sign-up and sign-in screens ahead of everything else in
the cloud spec — "làm giao diện đăng ký, đăng nhập cho tôi trước đi". That instruction does two documented things.
It **lifts the spec's own owner gate** for this slice only: §4.5's `C-A`..`C-J` device QA and the PR #6/#7 closes
still gate T012 onward, but not a task that ships no network call. And it **reverses D2**, which had cut email and
password out of v1; a Google-only flow has no registration step to draw, so the word "đăng ký" in the request could
not be served by the locked design. The reversal is recorded as D2′ in
[the spec](superpowers/specs/2026-12-24-kronium-cloud-backup-design.md) §0 and §5, not quietly.

The row is **T011** rather than the spec's original T011 because the spec numbered its work T009–T012 before the
registry spent T009 and T010 on other landings. §6 of the spec now carries the realignment: spec T010→T012,
spec T011→T013, spec T012→T014. Two documents that disagree about which task is which is how a `DONE` row ends up
citing the wrong commit.

What T011 does **not** do, despite the row's title: it adds no dependency, no `supabase/` directory, no manifest
intent-filter, no deep-link parser and no `src/cloudSupabase.ts`. `src/authMock.ts` is the only adapter, it keeps
accounts in memory and nothing else, and every screen says `MÔ PHỎNG` on its face. `README.md:3` still reads
"fully offline on Android" and stays that way until T014, because a mock moves no bytes and rewriting that sentence
now would be the registry claiming a feature the APK does not have.
