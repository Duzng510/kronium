# T003: Add a light theme with an Auto/Sáng/Tối switch

- **Status:** REVIEW
- **Branch:** `feat/t003-light-theme` **Profile:** service (Vite web app wrapped by Capacitor)
  **Depends:** none — it builds on the T001 token system already on `main`
- **PR:** — (committed but not pushed; the owner decides when)

## Goal

The owner can run Kronium on a light background without losing the subject colors, and can choose Auto
(follow Android), Sáng or Tối instead of being locked to the dark palette.

## Out of scope

- Per-item themes, scheduled theme switching, or a Material You / dynamic color mapping.
- Re-tuning the dark palette. Its values are untouched, so nothing changes for an existing user until they
  opt in.
- Any change to `kronium:v2:items`, `slotNumber`, or the notification ID ranges.

## Plan

1. `src/appearance.ts` (new) — `ThemePreference` / `ResolvedTheme`, key `kronium:v1:theme`,
   `clampThemePreference`, `loadThemePreference`, `saveThemePreference`, and a pure
   `resolveTheme(preference, systemDark)` so the media-query read stays in the caller.
2. `src/index.css` — one unlayered `:root[data-theme="light"]` block overriding the 19 `@theme` variables
   plus `color-scheme: light`; the dark-only `filter: invert(1)` on the time-picker icon gets a
   `filter: none` counterpart, since `color-scheme: light` already renders that icon dark.
3. `src/App.tsx` — `themePref` state, a `useLayoutEffect` writing `data-theme` on `<html>` and subscribing
   to `matchMedia("(prefers-color-scheme: dark)")`, and a `changeTheme` callback that persists.
4. `src/components/SettingsPanel.tsx` — a "Giao diện" group with three `aria-pressed` buttons.

## Why overriding CSS variables is enough

Measured on the built artifact rather than assumed: `.bg-surface` compiles to `var(--color-surface)`,
`.text-c0` to `var(--color-c0)`, and `.bg-c0/10` to
`color-mix(in oklab, var(--color-c0) 10%, transparent)`. The `@theme` defaults live in `:root,:host`
inside `@layer theme`; the light block lands outside every layer (brace balance 388/388 at its byte
offset, after `@layer utilities` closes), so it wins the cascade and no component file had to change.

## Risk and rollback

- **Irreversible steps:** none. A new localStorage key is added; `kronium:v2:items`, `kronium:v1:items` and
  `kronium:v1:pomodoro` are neither read nor written by this task.
- **Undo:** `git revert` once committed. On the device, removing `kronium:v1:theme` returns the app to
  `auto`, and the dark palette is the untouched default, so nothing is lost.
- **New dependency, secret or ADR needed:** none.

## Evidence

- **Gate:** `npx tsc --noEmit` exit 0; `npm run build` exit 0 → `dist/assets/index-D2RX6nGZ.css`, 28.88 kB.
- **Artifact layer:** the light block is present with all 19 variables and `color-scheme:light`, and
  `.bg-c0/10` still references `var(--color-c0)` — the override is live, not baked into the utility.
- **Contrast, measured** (WCAG ratio, throwaway script kept outside the repo): all 8 light subject colors
  clear 4.5:1 on both `ground` and `surface`; the worst pair is c3 and c5 at 4.86 on `ground`. `ink` 16.33,
  `muted` 5.56, `accent` on `ground` 5.13, `accent-ink` on `accent` 5.66, `danger` 6.51, `success` 5.38.
  The 10% tints stay distinguishable from `surface` (|ΔL| 0.13–0.15). The dark palette was not re-measured
  because it did not change.
- **Browser, live:** clicking Sáng gives `data-theme="light"`, body `rgb(241,244,248)`, card
  `rgb(255,255,255)`, `--color-c0` `#0d6e9e`, `color-scheme: light`, and `kronium:v1:theme` = `"light"`.
  Tối and Tự động restore the dark values; with `prefers-color-scheme: dark` true, auto resolves to dark.
  Exactly one button reports `aria-pressed="true"`. After a reload the stored choice survives and the app
  boots light.
- **Same-node proof:** one `.text-c3` badge reads `rgb(26,122,69)` (#1a7a45) in light and `rgb(111,227,161)`
  (#6fe3a1) in dark, so the override reaches real utilities in both directions with no component edit.
- **Not verifiable on this machine:** no screenshot. The in-app Browser panel is hidden
  (`NATIVE_BROWSER_VIEWPORT_UNAVAILABLE`, viewport 0×0) and this Linux box has no Chrome binary, so layout
  and spacing were never eyeballed — only computed styles were read. Two things still need a device: the
  native time-picker icon under `color-scheme: light`, and the Android status-bar / splash appearance under
  `EdgeToEdge.enable` on a light background.

## Done when

Committed on a task branch with a PR opened, and the owner has seen the light theme on the phone — status
bar icons and time picker included — before this row flips to `DONE` @ `<merge sha>`.