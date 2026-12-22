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

PRs: <https://github.com/Duzng510/kronium/pull/1>, <https://github.com/Duzng510/kronium/pull/2>,
<https://github.com/Duzng510/kronium/pull/3>, <https://github.com/Duzng510/kronium/pull/4>,
<https://github.com/Duzng510/kronium/pull/5>, <https://github.com/Duzng510/kronium/pull/6> (this branch).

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

T006 is committed on `fix/t006-toast-swipe-dismiss`, cut from `main` @ `40b9dff`, and open as PR #6. Its row is
`REVIEW` on the strength of the gate, 198 law assertions with 42
mutants killed and a pointer-event pass in the dev browser; what it still owes is a real thumb on a real phone,
so no merge sha can be cited. The second half of the same owner request — fuller, whole-week schedule templates —
is deliberately not here. That is T007, whose spec has to be confirmed first (the two 12-bloc tables, and whether
the 63 armed alerts they produce — 9 armed blocs × 7 days, since `enabled: false` blocs never reach
`buildScheduledNotifications` — survive the current `syncNotifications` sweep), and keeping it off this branch
stops a template rewrite from hiding a gesture regression.
