# Task registry

`ID | Task | Status | Branch | Doc | Depends` — Status is `TODO | DOING | REVIEW | DONE`.
One row = one task = one branch = one PR. A `DONE` row must point at `main` @ `<merge sha>`.

| ID   | Task                                                        | Status  | Branch                            | Doc                                            | Depends |
| ---- | ----------------------------------------------------------- | ------- | --------------------------------- | ---------------------------------------------- | ------- |
| T001 | Re-skin the visual system, add subject colors/labels and a pomodoro | REVIEW  | `feat/t001-ui-refresh-pomodoro`   | [T001](tasks/T001-ui-refresh-pomodoro.md)      | —       |
| T002 | Port repo text (code comments, docs, CI) to English; UI stays Vietnamese | DONE    | `docs/t002-english-port`          | [T002](tasks/T002-english-port.md)             | —       |

PRs: <https://github.com/Duzng510/kronium/pull/1>, <https://github.com/Duzng510/kronium/pull/2>

T002 landed on `main` @ `5df25477eefc4e6bcef44bb8496593b7466e3092` (PR #2, merged 2026-12-20). PR #1 is
merged at `c068270` while T001 still reads `REVIEW` — its row stays open on purpose, because the task owes
an on-device confirmation of background notifications before it can be closed.
