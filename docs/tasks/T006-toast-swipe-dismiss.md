# T006: Dismiss in-app toasts by swiping them away

- **Status:** REVIEW
- **Branch:** `fix/t006-toast-swipe-dismiss`, cut from `main` @ `40b9dff` (PR #5 merge)
- **Profile:** service (Vite web app wrapped by Capacitor) **Depends:** nothing in behavior; it only moves
  `src/App.tsx`, `src/components/ToastStack.tsx`, `src/index.css` and adds `src/toastDrag.ts`
- **PR:** not opened yet — pushing and opening are the owner's call

## Goal

A toast that appears inside the app today can only be tapped or waited out: one blanket
`window.setTimeout(_, 6000)` per message, so a card the user already read keeps occupying the top of the
screen. This task lets the user **throw it away with a horizontal swipe**, finger-tracked, and makes the
countdown wait while a finger owns the card.

The second half of the owner's request — fuller, whole-week schedule templates — is **T007**, deliberately
kept out of this branch: T006's acceptance is arithmetic and wiring, T007's is content plus sheet layout, and
mixing them means a template rewrite could hide a gesture regression.

## Decisions the owner made (2026-12-21)

1. **Gesture:** horizontal drag that follows the finger 1:1 and snaps back when released short of the
   threshold (option "A — Gạt ngang bám tay + nảy lại").
2. **Timing:** keep the 6-second lifetime, but **pause it while a finger is touching** the card.
3. **Noise:** several warnings become **one grouped card** instead of pushing the oldest out of a 3-card stack.
4. Five binding constraints attached to the approval, all implemented:
   - an ~8px drag threshold must suppress the synthetic `click` that follows `pointerup`, **including** a drag
     that stayed under one third of the width;
   - `pointercancel` snaps to 0 and re-arms the timer, and the whole gesture is locked to one `pointerId`;
   - `pointerdown` stores `remaining = max(0, deadline - downAt)`; a release that does not dismiss sets
     `deadline = releaseAt + remaining` with a ~500–800ms floor; clock entries are removed on dismiss/unmount;
   - `dragOffset` tracks 1:1 inside the dismiss zone (no damping before width/3) and `prefers-reduced-motion`
     kills the snap-back transition;
   - the grouped body must really break lines, skip an empty list, never print "+0 nữa", and keep
     `aria-live="polite"` on the fixed container.

## Numbers

Every value lives in exactly one place, `src/toastDrag.ts`, except where noted.

| Constant | Value | Chosen by |
| --- | --- | --- |
| `TAP_SLOP_PX` | 8 | owner ("~8px") |
| `DISMISS_DISTANCE_RATIO` | 1/3 of the card width | owner (gesture answer) |
| `DISMISS_VELOCITY_PX_PER_MS` | 0.6 | agent, pinned by law A3 |
| `VELOCITY_STALE_MS` | 100 | agent, pinned by law A4 |
| `MIN_RESUME_MS` | 600 | agent, inside the owner's 500–800 band |
| `TOAST_LIFETIME_MS` | 6000 | preserved from before this task |
| `LEAVE_MS` | 200 | must equal the card's `duration-200` class |
| `EXIT_OVERSHOOT_PX` | 24 | agent, pinned by law A7 |
| `MAX_VISIBLE_TOASTS` | 3 | unchanged, now exported from `ToastStack.tsx` |
| `GROUP_VISIBLE_LINES` | 3 | agent, `src/App.tsx` |

`DISMISS_DISTANCE_RATIO` is a **ratio, not a pixel count**: a 320px-wide card dismisses at ~107px of travel and
a 412px card at ~137px, so one number behaves the same on every phone. Law D-group asserts the threshold at
widths [120, 320, 375, 412, 768].

## Out of scope

- The Android notification shade. System notifications are already swipeable; this task only touches the
  in-app toast, and no notification ID, channel or `syncNotifications` call changes.
- Undo after dismissal, swipe actions (archive/pin from the card), vertical dismissal, and a drag handle.
- Raising the 3-card cap, which the owner's grouping decision replaces.
- Template content and the template sheet redesign — **T007**.
- Any new dependency, storage key or export field. `kronium:v2:items`, `kronium:v1:notes`,
  `kronium:v1:pomodoro`, `kronium:v1:theme` and the `version: 3` envelope are untouched.

## Plan

1. **`src/toastDrag.ts` (new)** — the whole decision surface as pure arithmetic on numbers: `dragOffset`,
   `dragOpacity`, `shouldDismiss`, `exitDirection`, `owedMs`, `resumeDeadline`, `isDragIntent`,
   `sampleVelocity`. Nothing touches the DOM, so every threshold is Node-testable and the component holds no
   `if` chain a gesture bug could hide in.
2. **`src/components/ToastStack.tsx`** — the card measures itself on `pointerdown`, captures the pointer, and
   runs a three-phase machine `idle | drag | leave`. Phase drives a mutually exclusive class set
   (`transition-none` while dragging, `transition-[transform,opacity] duration-200` otherwise), so no Tailwind
   layer override is needed to stop a transition mid-frame.
3. **`src/App.tsx`** — one clock per toast (`Map<id, { deadline, remaining, timer }>`) replaces the blanket
   timeout; `armToast` is the only writer of `setTimeout`, and `pushToastGroup` collapses a list of warning
   lines into a single card. Both multi-warning call sites (template skips, import fixes) now group.
4. **`src/index.css`** — one rule inside the existing `@media (prefers-reduced-motion: reduce)` block collapses
   the card's transition. No new `@keyframes`.
5. **`README.md`** — a **Toasts** section states the contract in one paragraph: the 3-card cap, the 6s life,
   one-third-of-width dismiss, the frozen countdown and its 600ms floor, the grouped card, and the fact that
   dismissal never cancels an alert.

## Design notes that are load-bearing

- **The card stays a real `<button>`.** Tap-to-dismiss and screen-reader behavior are unchanged; the gesture is
  layered on top. The cost is a synthetic `click` fired after every `pointerup`, which is why `swiped.current`
  exists: `isDragIntent(dx, dy)` is strict `>` `TAP_SLOP_PX` on either axis, so an 8px wiggle still dismisses on
  tap and a 30px drag that snapped back does not dismiss on the phantom click.
- **Velocity comes from the last sample, not press-to-release.** `handlePointerMove` stores `lastDx`/`lastDt`
  *before* overwriting `lastX`/`lastTime`, and `sampleVelocity` zeroes a sample older than `VELOCITY_STALE_MS`.
  Differencing the release position against an already-updated `lastX` makes velocity permanently 0 — the first
  draft of this file had that bug and law I32 pins it.
- **The fling must point where the card went.** `Math.sign(vx) === Math.sign(dx)`, so a rightward drag whose
  finger was moving left as it lifted snaps back instead of flying right.
- **The freeze is correct by construction.** `holdToast` snapshots `owedMs(deadline, now)` and clears the
  timer; `releaseToast` calls `armToast(id, resumeDeadline(now, remaining))`. Without the 600ms floor, holding a
  nearly-expired toast releases it with ~0ms left and it vanishes under the lifting finger.
- **`onLostPointerCapture` ends the drag as a cancel.** Found live, not theorized: a gesture whose `pointerup`
  never arrived left a card frozen on screen past its lifetime. `lostpointercapture` is the one event the
  browser guarantees when a capture ends, so it releases the hold; `endDrag` retires `drag.current` before
  anything else, which makes the later `pointerup`/`pointercancel` a no-op rather than a second fling.
- **`syncNotifications` is not swept by dismissal.** Toasts are UI-only; nothing here schedules or cancels an
  alarm, so `TEST_NOTIFICATION_ID` (999), `POMODORO_NOTIFICATION_ID` (950) and the
  `1000 + slotNumber * 10 + jsDay` law are all untouched.

## Risk and rollback

- **Irreversible steps:** none. No storage key, schema, ID range or migration changes.
- **Undo:** `git revert` the branch's commit. Behavior falls back to the 6s blanket timeout because
  `pushToast`'s signature and `ToastStack`'s props are the only seams.
- **Failure mode if a WebView mishandles pointer capture:** `drag.current` stays `null` after the first
  `lostpointercapture`, so a card can at worst fail to follow the finger and still be dismissed by tap. No path
  leaves a card stuck: dismissal by tap, by swipe, and by expiry all remain.
- **New dependency, secret or ADR needed:** none.

## Evidence

- **Gate:** `npm run typecheck` exit 0 and `npm run build` exit 0, both re-run after this doc and the registry
  row were written, so the green certifies the committed tree rather than a state mid-edit. Output
  `dist/assets/index-DAwxMA9u.js` 294.42 kB and `dist/assets/index-DrGMj5xY.css` 32.20 kB; the law suite and the
  42-mutant harness were re-run against that build and both report the numbers below. Every utility the
  card depends on is present exactly once in that emitted CSS — `.touch-pan-y{--tw-pan-y:pan-y`, the
  `touch-action:var(--tw-pan-x,) var(--tw-pan-y,)` composite, `transition-property:transform,opacity`,
  `.transition-none{`, `.select-none{`, `.whitespace-pre-line{`, `.duration-200{`, `.toast-card` — so the
  gesture does not depend on a class the Tailwind v4 scanner dropped. Note `.touch-pan-y` was asserted by its
  emitted declaration, not by grepping `touch-action:pan-y`, which returns 0 in v4.

- **Cross-task check:** the README edit re-ran `/tmp/kronium-t005-laws.cjs`, whose J8–J10 assert that file's
  content — still **195 pass, 0 fail**. T006's own suite never reads `README.md`, and nothing in this branch
  touches `src/store.ts`, so the serde and notes laws are unaffected.

- **Law script:** `/tmp/kronium-t006-laws.cjs`, outside the repo like T001/T004/T005's, run against
  `npx tsc --ignoreConfig src/toastDrag.ts --outDir /tmp/kronium-t006 --module commonjs --target es2022
  --esModuleInterop --skipLibCheck`. **198 assertions, 0 failures**, in twelve groups: constants (A),
  `dragOffset` identity/clamp/monotonicity/fuzz (B), `dragOpacity` (C), `shouldDismiss` thresholds across five
  widths (D), `exitDirection` (E), `isDragIntent` vs the click guard (F), frozen-countdown invariants (G),
  `sampleVelocity` staleness (H), fixed-string card wiring (I, 37), App clock wiring (J, 32), source CSS (K),
  built stylesheet (L).

- **The laws bite:** `/tmp/kronium-t006-mutations.py` applies each break to a throwaway copy — the 16
  arithmetic mutants are recompiled from mutated `src/toastDrag.ts`, the other 26 are text substitutions in the
  component, the App clock or the stylesheet — and re-runs the suite. **42 mutants, 42 killed, 0 survived.**

  | Mutation | Caught by | Mutation | Caught by |
  | --- | --- | --- | --- |
  | `dragOffset` clamps at half the card | B1 (6 fails) | card drops pointer capture | I1 |
  | 12px dead zone before tracking | B1 (6) | second finger retargets the card | I3 |
  | every move damped ×0.5 | B1 (7) | move stops checking `pointerId` | I2 |
  | distance threshold `>` not `>=` | D1 (5) | `pointerdown` never freezes | I4 |
  | fling ignores direction | D8 (3) | snap-back never resumes | I5 |
  | fling ignores the tap slop | D6 (2) | `pointercancel` takes the fling branch | I7 |
  | threshold becomes fixed 120px | D1 (7) | swipe still fires the dismiss click | I10 |
  | opacity never fades | C3 | card eats vertical scrolls | I15 |
  | opacity reaches 0 early | C3 | group body cannot break lines | I17 |
  | resume floor removed | G7 (5) | velocity read from a clobbered sample | I32 |
  | `owedMs` can go negative | G2 | card stops being a real button | I12 |
  | stale fling sample counts | H4 (3) | stack loses its live region | I14 |
  | tap slop widened to 24px | A1 (3) | capture loss ignores the hold | I35 (2) |
  | `isDragIntent` bites at the slop | F2 | `endDrag` keeps the record | I37 |
  | exit follows velocity first | E1 (5) | `LEAVE_MS` outlives the transition | A6 (2) |
  | pushToast back to a blanket 6s timer | J3 (4) | re-arm leaves the old timer | J4, J30 |
  | hold leaves the timer armed | J4, J31 | release re-arms full lifetime | J7 (3) |
  | empty group renders a blank card | J15 | overflow reads "và 0 nữa" | J16 |
  | group cap raised to 9 | J19 | warnings back to one card each | J21 (3) |
  | dismiss leaks its clock | J10 | nothing prunes evicted toasts | J11 |
  | visible cap hardcoded | J3 | reduced motion stops collapsing | K1 (3) |

- **Two suite holes the mutations found, not the app.** The first harness run printed "40 mutants → 40 killed"
  and was wrong twice over: every run had crashed on `readdirSync` of a `dist/assets` that does not exist under
  the mutated tree, and the 16 library mutants had silently reused the clean compiled module. The harness now
  treats a missing `FAIL:` summary as fatal, byte-compares each mutant compile against the clean one, pins
  `KRONIUM_DIST` to the committed build, and cross-checks the reported failure count against the parsed lines.
  With that fixed, 18 mutants survived and named two real gaps: `J4` counted `clearTimeout` calls across all of
  `App.tsx` (4 occurrences, so deleting any one still passed) and nothing pinned *which* callback stopped the
  timer. `J4` is now `>= 4`, and `J30`/`J31` slice `armToast`/`holdToast` by name and assert inside the body —
  both mutants now fail with the named function. The suite went 192 → 195 → 198 assertions.

- **Live pass** — Chromium through the in-app browser against `npm run dev` on port 5199, driven by dispatched
  `PointerEvent`s. The card is measured against a 343px width (this view is 0×0, see the caveat below).
  - **1:1 tracking:** `dx` 15/30/60/80/100/150/200 produced `translate3d(dx)` exactly, with opacity
    0.947522 / 0.895044 / 0.860058 / 0.737609 / 0.650146 — the arithmetic `1 − 0.6 · dx/343`, so no damping.
  - **Dismiss:** release at `dx` 200 (> 343/3) → `translate3d(367px)` (width + 24 overshoot), opacity 0,
    `pointer-events-none`, node detached 380ms later.
  - **Snap-back and the click guard:** `dx` 30 held 120ms past `VELOCITY_STALE_MS` → back to `0px`, opacity 1,
    `idle`; the synthetic `click` that followed was swallowed and the card survived.
  - **Fling branch:** 28px of travel with a fresh 2px/ms sample dismissed the card (node detached).
  - **Sign rule:** 8px rightward whose last sample pointed left → not dismissed, snapped to `0px`, alive.
  - **`pointercancel`:** cancelled at `dx` 150, which a `pointerup` would have dismissed → snapped to `0px`,
    `idle`, card alive.
  - **Multi-touch:** with finger 1 at `dx` 60, finger 2 pressed and dragged to 330 and the card stayed at 60;
    `pointerup` from that stranger pointer left the drag intact (`drag`, x=60).
  - **Freeze/resume:** `pointerdown` ~200ms into a card's life, held 7000ms — past `TOAST_LIFETIME_MS` 6000 —
    and it stayed mounted in `drag`; released at age 18692ms → back to `idle` at `0px` and it survived 2650ms
    more, then expired on its own.
  - **Capture loss:** `lostpointercapture` after `dx` 80 with no `pointerup` at all → `0px`, `idle`, and the
    card later expired rather than stranding the hold.
  - **Grouped card:** importing a v99 file with 5 junk item rows and 2 junk notes produced **one** card titled
    `Đã sửa khi import` whose body is three sentences joined by literal `\n` plus `và 5 nữa.` (8 warnings);
    computed `white-space: pre-line`, and at a forced 300px width the same node measures `offsetHeight` 80 vs
    16 with `nowrap` — the line breaks are real, and no "+0 nữa" string exists.
  - **Cap and stack:** `aria-live="polite"` on the fixed container; six rapid pushes never exceeded 3 mounted
    cards, and the visible set stayed the newest.
  - Afterwards the dev profile's `kronium:v2:items` and `kronium:v1:notes` were cleared and the dev server on
    port 5199 was shut down, so the probe left no state behind.

- **Not verified here, still owed:** how the swipe *feels* with a real finger — the tracking ratio, the 600ms
  resume floor, and whether 0.6px/ms is a fling a thumb actually makes — plus `prefers-reduced-motion` on a real
  device, real `setPointerCapture` semantics, and multi-touch on actual glass. This environment reports
  `NATIVE_BROWSER_VIEWPORT_UNAVAILABLE` with a 0×0 viewport, so screenshots and geometry reads are meaningless:
  the pass above stubs `getBoundingClientRect` for `.toast-card` only (343px) and stubs
  `setPointerCapture`/`releasePointerCapture` because a synthetic `PointerEvent` has no active pointer. Every
  assertion is about state the handlers produced, not pixels. A green suite here also does not mean the
  thresholds are right, only that the code obeys them.

## Done when

Committed on `fix/t006-toast-swipe-dismiss`. `REVIEW` → `DONE` needs the owner's word after swiping a toast on
the phone: dismiss with a real flick, snap back on a short drag, hold a card past 6s and watch it wait, and see
one grouped import-warning card instead of three pushes.
