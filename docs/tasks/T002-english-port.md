# T002: Port repo text to English, keep the UI Vietnamese

- **Status:** DONE
- **Landed:** `main` @ `5df25477eefc4e6bcef44bb8496593b7466e3092` (PR #2, merged 2026-12-20)
- **Branch:** `docs/t002-english-port` **Profile:** service (Vite web app wrapped by Capacitor) **Depends:** none
- **Agent scope:** push the branch, open the PR and merge it on the user's standing request in this task
- **PR:** <https://github.com/Duzng510/kronium/pull/2>

## Goal

Everything a developer reads — code comments, docs, CI log text — is English, while everything the user
sees stays Vietnamese. The repo becomes readable to a stranger without changing a single rendered string.

## Out of scope

- Any change to app behavior, layout, data keys, notification ids or the `lang="vi"` document attribute.
- The Android project: `android/app/src/main/res/values/strings.xml` already holds only `Kronium`.
- `android/app/src/main/assets/public/` — build output of `npx cap sync android`, not tracked in git.
- Translating the GitHub repository About text, which the user chose in Vietnamese on purpose.

## Plan

1. `src/**` — comments and JSDoc only. Two comments keep a Vietnamese phrase inside quotes on purpose,
   because they name an on-screen label the reader has to find: `"Hoàn tất sớm"` in `src/pomodoro.ts` and
   `"Test thông báo sau 5 giây"` in `src/time.ts`.
2. `src/index.css` — the palette-sync comment and the Android inset comment.
3. `README.md`, `docs/TASKS.md`, `docs/tasks/T001-ui-refresh-pomodoro.md` — prose rewritten in English,
   structure, code spans, measured numbers and law references left untouched.
4. `.github/workflows/build-apk.yml` — the two comment blocks plus three `::notice::`/`::warning::` log
   lines; `.gitignore`; `package.json` `description`.
5. Kept Vietnamese by design: `index.html` (`lang="vi"`, meta description), the seed items in
   `src/store.ts`, `ITEM_COLORS[].name` in `src/theme.ts`, `DAY_LABELS`, the error strings in
   `coerceItem`/`parseImport`/`notificationId`, and every notification title/body and toast.

## Risk and rollback

- **Irreversible steps:** none — text only, no runtime path changed.
- **Undo:** `git revert -m 1 <merge sha>` restores every file byte for byte.
- **New dependency, secret or ADR needed:** none.

## Evidence

- **Gate:** `npx tsc --noEmit` exit 0; `npm run build` exit 0 (`✓ built in 304ms`).
- **UI copy is byte-identical, measured at the shipped artifact:** the built bundle
  (`dist/assets/*.js`, `dist/assets/*.css`, source maps excluded) was scraped for every Vietnamese-bearing
  text run before the port and after it — **197 runs, `diff` empty**, so no string reaching the screen moved.
- **RED probe against that check:** `Tất cả · {total}` in `src/components/GroupChips.tsx` was changed to
  `Tất Cả · {total}`, rebuilt, and the same diff reported exactly one changed run
  (`< Tất cả ·` / `> Tất Cả ·`, exit 1). The file was restored from a copy and the diff went back to empty,
  so the check bites instead of passing vacuously.
- **Source-layer parity:** of the Vietnamese-bearing lines in the tree, every one still present after the
  port exists verbatim in `HEAD`. The only two new Vietnamese-bearing lines are the English comments that
  quote an on-screen label, listed in Plan step 1.
- **Doc fidelity:** backtick counts unchanged (`README.md` 98 → 98, T001 doc 144 → 144); the numeric token
  multiset and every `law N` reference in the T001 doc are identical; no code identifier, storage key,
  artifact hash or dimension was lost from any doc. Enumerated differences, all intentional: the formula
  term `thứ` → `weekday`, the artifact label `` `tên: kronium-apk` `` → `` `name: kronium-apk` `` (matching
  the real workflow key), and one lost digit `7` that came from the day abbreviation `T7`.
- **Residual Vietnamese after the port:** `src/**` 165 lines — all of them string literals or JSX text;
  `README.md` 2 lines and the T001 doc 8 lines, both quoting on-screen text as evidence; `docs/TASKS.md` 0;
  `index.html` 1 (the meta description); the Android project 0.

## Done when

Gate green, the bundle UI diff empty, the PR merged into `main`, and this row flipped to `DONE`. All four
are met: `tsc` + `build` exit 0, 197 UI runs identical, PR #2 merged at the sha above, row flipped in the
same commit that records it, and the merged branch deleted.
