# AGENTS.md — kronium

Repo authority. The shared house rules live outside this repo; where the two disagree, **this file wins**.

## 0. Shape

- **Mode:** `solo` — the owner merges everything; an agent's line is the PR.
- **Profile:** `Mobile` (`android/`, `capacitor.config.ts`) + `UI app (web)` (`src/`, `index.html`, `vite.config.ts`).
- **Stage:** `prototype` — laws 1-6; promote to `product` when a gate exists.
- **Host:** GitHub (`github.com/Duzng510/kronium`, public) · Arch Linux · zsh · CI GitHub Actions
  (`.github/workflows/build-apk.yml`).

## 1. What this is

A weekly-recurring schedule planner with a Pomodoro timer, running fully offline on Android. Data lives in
the device's `localStorage`; alerts are fired by Android itself, so they still go off when the app is
closed. The UI is Vietnamese-only; repo text is English (`docs/tasks/T002-english-port.md`).

## 2. Sources of truth

One fact has one home; read it, never inline it.

| Fact | Single source |
| --- | --- |
| Storage keys, schema and export format | [README.md](README.md) Data / Notes / Pomodoro sections; `src/store.ts`, `src/notes.ts`, `src/pomodoro.ts` |
| The two sample timetables | `src/templates.ts` |
| Part-of-day buckets | `src/templateBuckets.ts` |
| Toast swipe thresholds | `src/toastDrag.ts` |
| Group colours and theme | `src/theme.ts`, `src/appearance.ts` |
| Task state | [docs/TASKS.md](docs/TASKS.md) + `docs/tasks/TNNN-*.md` |
| Build and APK pipeline | `.github/workflows/build-apk.yml` |

## 3. Conventions

- Branch `<type>/tNNN-<kebab-slug>`; `type` in `feat fix art docs chore test perf refactor ci`.
- Commit `<type>(<scope>): imperative summary` — no trailing period, no `wip`, task ID in the body.
- Task doc `docs/tasks/TNNN-<kebab-slug>.md`, copied from [`docs/tasks/_TEMPLATE.md`](docs/tasks/_TEMPLATE.md).
- Registry status ∈ `TODO DOING REVIEW DONE`; a `DONE` row cites `main` @ `<merge sha>`.
- No machine paths or secrets in tracked files.

## 4. The gate

No single gate exists yet (recorded gap below). The only automated checks are `npm run build`
(`tsc --noEmit` + `vite build`) and the APK workflow; there are no unit tests and no device/emulator
smoke, so the `Mobile` profile minimum is not yet met.

## 5. Skill routing: by file type, before editing

- `.ts`, `.tsx`, `.css` under `src/` -> load `web-app`; renderer layer only — no new UI dependency without a named yes.
- `android/**`, `capacitor.config.ts`, `.github/workflows/*.yml` -> no skill for Android/Gradle; plan only,
  never apply against a live device.
- `src/templates.ts`, `src/time.ts`, `src/templateBuckets.ts`, `src/toastDrag.ts` -> no skill; pure logic.
- This file wins: the repo's own laws never yield to a skill's commands.

## 6. Recorded gaps

- No `tools/verify.sh` or test runner yet — prototype stage, no task owns them yet.
- No `docs/adr/`: decisions so far are recorded in their task doc.
