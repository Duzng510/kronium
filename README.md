# Kronium

A weekly-recurring schedule planner with a Pomodoro timer, running fully offline on Android.
Data lives in the device's `localStorage`; the alerts are fired by Android itself, so they still go
off when the app is closed.

- `appName = Kronium`, `appId = com.duzng.kronium`
- Notification channel: `kronium-alerts`
- Stack: Vite + React + TypeScript + Tailwind v4, wrapped by Capacitor (`@capacitor/local-notifications`)
- The UI is Vietnamese-only. On-screen labels are quoted below exactly as the app renders them.

## Status

Stage **prototype** — working app, single report-only gate (`tools/verify.sh`), no device smoke yet; see
[AGENTS.md](AGENTS.md) and [docs/TASKS.md](docs/TASKS.md).

## Requirements

- Node.js 22.12 or newer with npm (`vitest` declares that engine floor, and CI uses 24); the dependency tree is
  pinned by `package-lock.json`. Tests need `npm ci`, not `npm ci --omit=dev`.
- For the APK: Android SDK and JDK 21 — the version pinned as `JAVA_VERSION` in
  `.github/workflows/build-apk.yml` — or use that workflow instead of a local SDK.

## Run in the browser

```bash
npm ci
npm run dev
```

A browser has no real notification permission: the app runs in web preview mode and simulates
notifications with a toast on screen.

## Run on the phone

```bash
npm run build          # emits dist/
npx cap sync android   # copies dist/ into android/app/src/main/assets/public
cd android && ./gradlew assembleDebug
```

Requires the Android SDK (Android Studio or `cmdline-tools`). If you would rather not install the SDK,
use the CI workflow below.

## Build the APK with GitHub Actions

`.github/workflows/build-apk.yml` runs on every push to `main` (and can be triggered manually via
*Actions → Build APK → Run workflow*):

`npm ci` → `npm run build` → `npx cap sync android` → `./gradlew assembleDebug` → upload artifact
`name: kronium-apk`.

Download `app-debug.apk` from the run's **Artifacts** section and install it directly on the device.

## After installing on the device

1. **App info → Pin → Unrestricted.** Skipping this lets Android defer the alerts while the app runs
   in the background.
2. Grant the **notification** permission, plus **exact alarms / Alarms & reminders** if the device asks.
3. Open the app, go to **Cài đặt / Báo thức** → press **Test thông báo sau 5 giây** to confirm, then
   **Đồng bộ lại báo thức**.

## Data

Key `kronium:v2:items`. Each item holds `id`, `slotNumber` (unique, generates the notification ID
`1000 + slotNumber * 10 + weekday`), `title` (at most 120 characters), `daysOfWeek` (0 = Sunday … 6 = Saturday),
`startTime`, `endTime`, `remindBeforeMinutes` (0–1439), `note` (at most 500 characters), `enabled`, `colorId` (0–7,
an index into the fixed palette), `group` (free-form label, at most 24 characters, empty = unclassified). Those
three limits are declared once, in `src/store.ts`, and the edit sheet reads them from there for its inputs.

The first time the app opens on a new build, data is read from `kronium:v1:items`, filled with
`colorId = 0` / `group = ""` and written to the v2 key; **the v1 key is left untouched**, so
`slotNumber` — and the whole alert schedule — stays the same.

When a key holds bytes the app cannot read — truncated JSON, a value that is not an array, a row that will not
fit the schema — the read is reported **corrupt**, not empty: whatever survived is shown, nothing is written
back, and the original bytes are copied to `kronium:v2:items:corrupt:<timestamp>` (notes:
`kronium:v1:notes:corrupt:<timestamp>`) so they stay recoverable. Auto-save resumes the moment you act on
purpose — an import, or any add / edit / delete / toggle — and the toast names the archive key. A key that was
never written stays an empty schedule, which is still legal.

Export/Import JSON carries `version: 4` and holds **three** things — the `items` array, the `notes` array and a
`pomodoro` block — in one file. Opening a `version: 1`, `2` or `3` file still works: a file with no `notes` field
leaves the notes on the device untouched, while `"notes": []` is read as an explicit clear. `pomodoro` is read the
same way and is written as **absent rather than null** when there is nothing to say: a block naming none of
`cycle` / `presetMinutes` / `days` says nothing, a block naming them is returned as the statistics it means —
`"days": {}` included, which is a genuinely empty history. **Reading it is not yet applying it**: an import restores
the schedule and the notes and leaves the statistics on the device alone, because the restore rule (live session
wins, history replaced) still needs a home in the timer. A running pomodoro never travels: `endsAt` is an absolute
stamp on another machine's wall clock, so a file that carries a session loses it on import and the toast says so. A file with
`"items": []` is a backup of an emptied
schedule and restores to exactly that; a file whose rows are all invalid is refused instead, because importing it
would be a wipe. A missing or duplicated `slotNumber` is
re-assigned, and a duplicated `id` gets a fresh one so two rows never share a key — an import says how many it
re-issued, a stored list is repaired without a message. The three sample items load only when neither key has ever
existed; delete every entry and the app will not re-seed itself.

Two ready-made timetables, **Sinh viên** and **Người đi làm**, live in `src/templates.ts` and are reached from
**Cài đặt / Báo thức → Thời gian biểu mẫu → Chọn lịch mẫu**. Each one is **twelve blocs spanning 05:30 to
before midnight, and every bloc repeats identically on all seven days**, so each day tab shows the same shape.
Only the blocs that need to be announced carry an alert (five in the student day, four in the worker day), which
keeps a full week at 9-11 alarms a day instead of one bell per bloc. Applying one *appends* to the current
schedule — nothing is deleted, the rows already there keep their `slotNumber` and therefore their alert IDs, and
the template rows take the lowest free numbers. Templates add no storage key and no schema change.

The preview in that sheet groups the blocs under the four parts of day defined in `src/templateBuckets.ts`
(Sáng before 11:00, Trưa to 13:59, Chiều to 17:59, Tối after). A bloc owns `[start, end)`, so one that ends
exactly on a boundary belongs to the earlier part of day only. A bloc that runs across a boundary keeps its full
row in the part of day where it starts and repeats below as a "kéo dài đến" line in each later part it touches,
so nothing is missing when you read the afternoon; those continuation lines are preview-only and are not added as
extra items.

Notification ids: `999` for the test button, `950` for pomodoro, `>= 1000` for the schedule.

Theme preference is `kronium:v1:theme` (`auto` | `light` | `dark`, default `auto`); `auto` follows the
device dark-mode setting and re-reads it while the app is open. The switch is under
**Cài đặt / Báo thức → Giao diện**. The schedule keys above are untouched by it.

## Notes

Side notes are free text that is not an appointment: **Ghi chú** (the notepad button in the header). They live
on their own key `kronium:v1:notes` as `{ id, text, createdAt, updatedAt, pinned }`, with `text` capped at the
same 500 characters an item's note already uses — so moving a line between the two never truncates it. A blank
note is never stored, `updatedAt` never precedes `createdAt`, and both stamps are clamped into the range a
`Date` can hold (an absurd number from a hand-edited file becomes the furthest representable date rather than
crashing the panel), and the list is always ordered pinned-first then
most recently edited, in the panel, in the key and in the exported file alike. Notes are not linked to schedule
items, are not covered by the v1 → v2 migration, and travel with the schedule in the one export file.

## Day list

A row spends its ~176 text pixels on the title first. Consecutive weekdays collapse into one span
(`T2–T6`, and `T6–CN` across the weekend) via `dayRangeLabel` in `src/time.ts`, a bloc on all seven days reads
**Mỗi ngày**, and the zero-minute reminder reads **Đúng giờ**. The group pill sits on the detail line rather than
beside the title, and disappears while that group is the active filter, because every row on screen already
carries it.

The filter chips count **the selected day**, not the whole schedule, so `T5 14` and `Tất cả · 14` agree; a group
with no item today still shows as `· 0` while it is the active filter, so it can always be tapped off. Both
horizontally scrolling rows fade at their edges (`edge-fade-x`) instead of cutting a tab mid-glyph.

A group label keeps one color everywhere it appears — the pill, the chip dot, the "Đang diễn ra" card — from
`groupColorFor` in `src/theme.ts`, which hashes the label into the same 8-color palette. This is deliberately
independent of a row's own `colorId`, which is free choice per item and drives its timeline dot and card border.
Two different labels can hash to the same color; the text is the identifier, the color is only for scanning.

## Toasts

In-app feedback (`Cài đặt / Báo thức` results, import fixes, template skips) renders as a stack of at most
**three** cards, each living **6 seconds**. A card is a real button — tap it to dismiss — and it also swipes
away: a horizontal drag follows the finger one-to-one and releases past **one third of the card's own width**
flies off, while a shorter drag snaps back. A fast flick dismisses from less, and any drag past ~8px swallows
the `click` the browser fires afterwards, so a swipe never double-dismisses. The countdown **freezes while a
finger is on the card** and resumes on release with the time it had left, never less than 600ms; if capture is
lost without an up or cancel event, the hold is released anyway. Every threshold is a named constant in
`src/toastDrag.ts`, which holds no DOM code. Multiple warnings from one action arrive as a **single** card
showing the first three lines plus `và N nữa.`, and dismiss is not undo — nothing here touches
`syncNotifications`, so removing a card never cancels an alert.

## Pomodoro

Its own key `kronium:v1:pomodoro`, separate from the schedule. Sessions advance on the wall clock
(`endsAt`), so the timer stays correct while the app is closed and rolls forward into the break phase
when reopened. Fixed presets of 15/25/50 minutes, a 5-minute short break, a 15-minute long break after
every 4 sessions; once a break ends the timer returns to idle. Stats count sessions and minutes per
device-local day and keep the last 60 days; since `version: 4` they also travel in the export file as a
`{ cycle, presetMinutes, days }` block, while the running session stays on the device. Pomodoro alerts share the single id `950`, so only one entry is ever
armed: while the app is open a phase change re-arms it for the phase that just started, which is why both a session
and a break announce their end. With the app closed only the entry that was armed when the app last ran goes off
(scheduled with `allowWhileIdle`, so it is meant to survive Doze — not yet measured on a device), and a break that
began while the app was shut never announces itself, because nothing re-armed `950` after that alert fired.

## The gate

One command, report-only:

```bash
tools/verify.sh
```

It checks `node`/`npm`/lockfile/`node_modules` as preconditions (a missing precondition is a FAIL, never a
skip), then `tsc --noEmit`, `vitest run`, the committed cloud-law matrix (`tools/cloud-laws.mjs`, standalone as
`npm run check:cloud`), `vite build`, the bundle sizes, and finally that it wrote nothing.
`tools/blob-size.mjs` is the sibling script that re-measures the snapshot byte ceiling; it is not part of the
verdict and is run when that ceiling is questioned.
It deliberately does **not** run `npx cap sync android`: that rewrites
`android/app/src/main/assets/public`, and a gate must not repair the tree it audits. Run it yourself when you
want the Android assets refreshed:

```bash
npm run build && npx cap sync android
```

The checks it cannot run yet — linter, component tests, device smoke, bundle-size budget — are listed as
`GAP` lines in its own output and recorded in [AGENTS.md](AGENTS.md) §4 and §6.

## Docs

- Working agreement and conventions: [AGENTS.md](AGENTS.md)
- Task registry: [docs/TASKS.md](docs/TASKS.md); per-task evidence: `docs/tasks/`

## Licence

MIT — see [LICENSE.md](LICENSE.md).
