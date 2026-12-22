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
| T007 | Make the two schedule templates twelve full-week blocs with a part-of-day preview | REVIEW | `feat/t007-template-full-week` | [T007](tasks/T007-template-full-week.md) | T004 |
| T008 | Sync notifications by diff instead of cancelling and rescheduling every entry | TODO | — | — | T007 (git only) |

PRs: <https://github.com/Duzng510/kronium/pull/1>, <https://github.com/Duzng510/kronium/pull/2>,
<https://github.com/Duzng510/kronium/pull/3>, <https://github.com/Duzng510/kronium/pull/4>,
<https://github.com/Duzng510/kronium/pull/5>, <https://github.com/Duzng510/kronium/pull/7> (this branch).
PR #6 carries `fix/t006-toast-swipe-dismiss`, whose own `T006` row lives on that branch rather than here.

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

T007 is committed on `feat/t007-template-full-week`, cut from `main` @ `40b9dff`, and open as PR #7. Its
twelve-bloc tables and the **63-armed-entry** reading were confirmed in chat before any code was written, which is
why the branch carries no change to `src/notifications.ts`: the templates arm 5 student + 4 worker blocs and every
bloc repeats on all 7 days, so `5 + 4` × 7 = 63 pending notifications, matching the 9/11/10/11/10/11/9 a-day
budget. An earlier draft of this row said 168, which counted all 24 blocs and ignored
`buildScheduledNotifications` skipping `enabled: false` (`src/notifications.ts:124`). Its row stays `REVIEW`
because the sheet has not been seen on a phone and no armed template bloc has been confirmed to fire there. This
branch predates T006's registry row, so merging both adds two rows to the same table — the conflict is textual
only.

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
