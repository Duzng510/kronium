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
| Cloud backup + Google sign-in decisions, and the blob contract they pinned | [docs/superpowers/specs/2026-12-24-kronium-cloud-backup-design.md](docs/superpowers/specs/2026-12-24-kronium-cloud-backup-design.md); its machine checks live in `tools/cloud-laws.mjs` |
| The two sample timetables | `src/templates.ts` |
| Part-of-day buckets | `src/templateBuckets.ts` |
| Toast swipe thresholds | `src/toastDrag.ts` |
| Group colours and theme | `src/theme.ts`, `src/appearance.ts` |
| Task state | [docs/TASKS.md](docs/TASKS.md) + `docs/tasks/TNNN-*.md` |
| What the gate runs and what it refuses to run | [`tools/verify.sh`](tools/verify.sh) + this file §4 |
| Test layout | `src/*.test.ts` next to the module under test; the storage fake is `src/testLocalStorage.ts` |
| Build and APK pipeline | `.github/workflows/build-apk.yml` |

## 3. Conventions

- Branch `<type>/tNNN-<kebab-slug>`; `type` in `feat fix art docs chore test perf refactor ci`.
- Commit `<type>(<scope>): imperative summary` — no trailing period, no `wip`, task ID in the body.
- Task doc `docs/tasks/TNNN-<kebab-slug>.md`, copied from [`docs/tasks/_TEMPLATE.md`](docs/tasks/_TEMPLATE.md).
- Registry status ∈ `TODO DOING REVIEW DONE`; a `DONE` row cites `main` @ `<merge sha>`.
- No machine paths or secrets in tracked files.

## 4. The gate

`tools/verify.sh` is the single verdict since T009 (2026-12-24): preconditions, `tsc --noEmit`, `vitest run`,
`tools/cloud-laws.mjs`, `vite build`, bundle sizes, and a self-check that it wrote nothing. It is report-only — no
`--fix`, and no `npx cap sync android`, which mutates `android/`. `npm run build` stays the pre-publish check.
`tools/cloud-laws.mjs` (also `npm run check:cloud`) is committed rather than parked in `/tmp` because `/tmp` here is
tmpfs and the T001-T006 law scripts did not survive it; it runs the K-A/K-B blob matrix from the cloud spec §4.2 and
the K-G/K-H/K-I account-UI laws from T011, and proves each law bites by re-running it against a mutated copy outside
the repo.

Still open, and the reason the `Mobile` profile minimum is not met: no device-or-emulator smoke, no linter,
no component/e2e environment (vitest runs in `node`, `jsdom` was declined), no bundle-size budget. The gate
prints each of these as a `GAP` line instead of skipping it silently.

## 5. Skill routing: by file type, before editing

- `.ts`, `.tsx`, `.css` under `src/` -> load `web-app`; renderer layer only — no new UI dependency without a named yes.
- `android/**`, `capacitor.config.ts`, `.github/workflows/*.yml` -> no skill for Android/Gradle; plan only,
  never apply against a live device.
- `src/templates.ts`, `src/time.ts`, `src/templateBuckets.ts`, `src/toastDrag.ts` -> no skill; pure logic.
- `src/store.ts`, `src/pomodoro.ts` -> no skill; pure logic under the cloud laws, so change them only together with
  `tools/cloud-laws.mjs` and keep `src/*.ts` runtime import specifiers explicit (`.ts`) — that is what lets the laws
  import the module in plain Node.
- `src/cloud.ts`, `src/authState.ts` -> no skill; the seam and its reducer. `src/cloud.ts` imports nothing at all and
  `src/authState.ts` reaches only relative paths, because law K-G loads both in plain Node — an SDK import there is a
  gate failure, not a taste choice. Every sentence a person can read is declared once in `src/authState.ts`.
- A form under `src/components/` -> `noValidate`, always: Chrome answers a bad `type="email"` in English before the
  app's Vietnamese hint exists, and no text-scanning law can see it. T011 found this in a browser.
- Tests (`src/*.test.ts`) -> no skill; run them through `tools/verify.sh`, which is the verdict.
- This file wins: the repo's own laws never yield to a skill's commands.

## 6. Recorded gaps

- No `docs/adr/`: decisions so far are recorded in their task doc.
- No linter and no bundle-size budget; both are `UI app (web)` profile minimums, listed as `GAP` by the gate.
- The `Mobile` minimum of one device-or-emulator smoke has never been run; T009's blind points and their
  measurement recipes are in [docs/tasks/T009-data-integrity-and-gate.md](docs/tasks/T009-data-integrity-and-gate.md).
