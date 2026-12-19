# T001: Re-skin the visual system, add subject colors/labels and a pomodoro

- **Status:** REVIEW
- **Branch:** `feat/t001-ui-refresh-pomodoro` **Profile:** service (Vite web app wrapped by Capacitor) **Depends:** none
- **Agent scope:** push the branch and open the PR; merging is the user's job (law 10)
- **PR:** <https://github.com/Duzng510/kronium/pull/1>

## Goal

The user can tell which subject belongs to which group and what is happening right now without opening
each entry: the weekday schedule becomes a colored timeline with group labels, plus a focus timer that
keeps running while the app is closed.

## Out of scope

- A weekly grid screen, Material You / dynamic color, light theme.
- Free-form session lengths, chained notification sounds, audio or vibration, exporting stats to a file.
- Moving, relabeling or changing the behavior of any control that already existed.

## Plan

1. `src/types.ts`, `src/store.ts` — v2 schema (`colorId` 0–7, `group` ≤ 24 characters), key
   `kronium:v2:items`, one-way migration from `kronium:v1:items` that never deletes the old key,
   export `version: 2`, import tolerant of both v1 files.
2. `src/theme.ts`, `src/index.css` — an 8-color palette emitted as static Tailwind classes (`bg-cN/10`,
   `border-cN/45`, `stroke-cN`) so JIT can generate them, color tokens `--color-c0..c7`, a spring for
   the sheet, the `kronium-rise`/`kronium-pop` keyframes and a `prefers-reduced-motion` block.
3. `src/components/` — `NowCard.tsx` replacing `FocusCard.tsx` (progress ring + upcoming items),
   `ItemRow.tsx` becoming a timeline row with an axis/colored dot/stagger, `GroupChips.tsx` filtering by
   label, `ItemSheet.tsx` gaining a color picker and a label input with a datalist.
4. `src/pomodoro.ts` — a pure wall-clock engine (`endsAt`), `rollForward` catching phases up on reopen,
   `completeNow` crediting the minutes actually run, per-day stats pruned to 60 days, junk data parsed
   back to defaults.
5. `src/notifications.ts` — the end-of-phase signal on key `950`, sitting below the `>= 1000` range that
   `syncNotifications` sweeps, so the schedule can never delete a pomodoro notification by mistake.
6. `src/App.tsx` — 1 s tick, the `rollForward` effect, migration toast, pomodoro panel, a header clock.

## Risk and rollback

- **Irreversible steps:** the `kronium:v1:items` → `kronium:v2:items` migration on the user's device. It
  only adds the new key, never deletes or rewrites v1, so `slotNumber` and every notification ID derived
  from it stay identical.
- **Undo:** after merge, `git revert -m 1 <merge sha>`. On the device, the old build reads the intact
  `kronium:v1:items`, so the schedule and its alerts survive; the worst-case loss is the `colorId`/`group`
  of entries created or edited on v2, plus the pomodoro stats in `kronium:v1:pomodoro` (to wipe it, remove
  that key itself).
- **New dependency, secret or ADR needed:** none — `@capacitor/local-notifications` was already there
  from bootstrap.

## Evidence

- **Gate:** `npx tsc --noEmit` exit 0; `npm run build` exit 0. Re-run on a clean clone + `npm ci`
  (law 6): exit 0, artifact hashes matching the local build (`index-Dz_2f45y.css`, `index-C-oeet2J.js`),
  so no orphan dependency. The built CSS contains all three utility groups for **all 8** colors — checked
  at the final artifact layer, not trusted from a source declaration.
- **RED before GREEN (law 4):** a 77-assertion pure script (migration, preset clamping, the
  short/short/short/long 4-session cycle, catching up a 2-hour app closure, pause/resume, complete-early,
  junk-data parsing, the 60-day prune, WCAG contrast ratios). Forcing `slotNumber: 0` during migration and
  deleting the v1 key ⇒ **PASS=74 FAIL=3**, exactly the three cases that preserve `slotNumber`/the old key,
  exit 1. Restoring from the copy ⇒ **PASS=77 FAIL=0**, exit 0.
- **Bug the RED pass found:** `completeNow` returned `committed: 0` even though it had just credited a
  session, because it spread the `rollForward` result; fixed to `rolled.committed + 1`.
- **Manual check (browser):** the migration toast appears and the v1 key survives; chips
  `Tất cả · 4 / Chính quy · 2 / Thể dục · 1`, pressing a chip leaves exactly the labeled entries in the
  list and the heading becomes `Lịch T6 · 1 mục · Chính quy`, pressing again returns 2 rows. The sheet has
  8 color cells (min-height 44 px, 4 columns), the selected cell matches `colorId`, the datalist is drawn
  from labels already used, `maxLength = 24`; switching Cam → Tím and changing the label then saving puts
  `colorId: 1`, `group: "Cá nhân"` in localStorage with `slotNumber: 2` unchanged, and the row moves to
  `border-c1/45 bg-c1/10`. Pomodoro: choosing the 15 preset stores it as the preset, starting creates
  `phase: "work"`, winding the wall clock past `endsAt` gives `cycle 0 → 1` + stats
  `2026-12-18: 1 phiên/15 phút` + the toast "Xong phiên tập trung"; "Hoàn tất sớm" produces the toast
  "Đã ghi nhận phiên"; an ending long break resets `cycle 4 → 0` with `session: null`, the toast
  "Hết giờ nghỉ" and simulated notification id 950 "Xong giờ nghỉ".
- **Not verifiable on this machine:** the real background notification at the end of a session, and how it
  looks in a real viewport (the headless environment reports `clientWidth = 0`, so only computed styles
  could be compared: `min-height 44px`, FAB 56 px, switch 44×56 px). Needs confirming on device after the
  APK is installed.

## Done when

The green gate on a clean clone is in place; still missing a `DONE` row pointing at `main` @
`<merge sha>` once the user merges, the branch deleted per law 16, and the user confirming the background
notification and the visuals on the phone.
