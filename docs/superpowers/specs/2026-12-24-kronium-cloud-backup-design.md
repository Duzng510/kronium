# Kronium cloud backup + Google sign-in — design

Status: **design approved in chat 2026-12-24, sections 1-4 reviewed and locked by the owner.** Amended
2026-12-25 (see D2′ above, §0.1 and §6): D2 is reversed, the numbering in §6 is realigned to the registry, and the
gate below is lifted for the auth UI only.
Owner gate: ~~implementation of T009-T012 starts only after the owner finishes real-device QA (`C-A`..`C-J` in §4.5)
and closes PR #6 / PR #7.~~ **Lifted on 2026-12-25 by the owner for the UI slice only** ("làm giao diện đăng ký,
đăng nhập cho tôi trước đi"), which became registry row T011. The gate still binds every row that touches the
network: T012 (migration), T013 (adapter + OAuth + deps), T014 (cloud actions).

Repo text is English (`docs/tasks/T002-english-port.md`); every user-visible string below is Vietnamese and is
quoted exactly as it must render.

---

## 0. What was decided, and what it reverses

| # | Decision | Notes |
| --- | --- | --- |
| D1 | Purpose is **identity + cloud backup** | not realtime sync, not a multi-client API |
| D2 | ~~v1 sign-in is **Google only**, via `signInWithOAuth`~~ **REVERSED 2026-12-25 → D2′:** v1 sign-in is **Google + email/password** | The original cut removed Supabase's mailer limits from the critical path. The owner asked for a "đăng ký" screen, and a Google-only flow has no registration step to show — the first OAuth sign-in silently creates the row. D2′ keeps Google as the primary action and adds `signUp` / `signInWithPassword` / `resetPasswordForEmail` behind a "Dùng email" link. The mailer cost D2 was avoiding is now an accepted dependency of T013, not of T011. |
| D3 | Sign-in is **optional and default-off** | the app stays usable with no account and no network |
| D4 | Multi-device semantics: **snapshot list, never overwrite** | every upload appends a row; restore picks one explicitly |
| D5 | Blob carries `items + notes + pomodoro`; **theme stays device-local** | `kronium:v1:theme` (`src/appearance.ts:4`) is never uploaded |
| D6 | **Architecture: client → PostgREST directly.** No FastAPI, no Cloudflare Worker, no `server/` service | enforcement lives in SQL: RLS + `CHECK` + trigger. `cloudAdapter` keeps its interface so that adding a server later replaces exactly one file |
| D7 | Provisioning targets an **existing** Supabase project | no create-new steps; §4.4 says what may and may not be changed there |
| D8 | Laws for this feature are **committed to the repo** (`tools/cloud-laws.mjs`) | convention change, see §4.1 |

### 0.1 Two reversals this feature causes, stated explicitly

1. **`README.md:3` says the app runs "fully offline on Android".** That sentence is no longer true as written and
   must be rewritten: offline is still the default and still the guaranteed mode; the cloud is an opt-in that can
   fail without touching local data. `docs/TASKS.md` records that a previous owner decision rejected a
   backend/login entirely — D1-D6 are a deliberate reversal of it, not an oversight.
2. **`docs/TASKS.md` row format** gains rows. Written on 2026-12-24 as "four rows (T009-T012)", but the registry
   had already spent those two IDs on other work the same week — T009 is `data-integrity-and-gate` (DONE) and T010
   is `blob-v4`. The realignment in §6 moves the cloud work to T011-T014 and leaves the blob task where it landed.
3. **Sign-in stops being Google-only** (D2 → D2′, 2026-12-25), which adds an email + password path the owner had
   closed on 2026-12-24. §5 is amended to match.

### 0.2 Things D6 makes impossible, and therefore kills

Dying with the Worker: the 10 ms CPU spike measurement, CORS preflight work for origin `https://localhost`, and
sending an `apikey` header by hand. **The HS256-vs-RS256 / `jwks.json` question also loses its load-bearing role**
— nothing in this design verifies a JWT itself; PostgREST and GoTrue do. It survives in §4.4 only as project
inventory, because it becomes relevant again if a server is ever reintroduced.

---

## 1. Invariants (local-first contract)

Every implementation task is reviewed against these six. A failure to satisfy any one of them is a defect, not a
trade-off.

| ID | Invariant | Where it is enforced |
| --- | --- | --- |
| I1 | No cloud outcome may delete, lock or overwrite `localStorage` data. | `src/cloudSupabase.ts` never calls `saveItems`/`saveNotes`/`saveRecord`; only the existing state effects write |
| I2 | No cloud outcome may call `syncNotifications`, `cancel` or `schedule`. | law **K-F** asserts no cloud module imports `src/notifications.ts`; QA `C-C` proves alarms still fire on a dead network |
| I3 | Restore is always an explicit user pick of a visible row. No "restore latest" button exists. | `AccountSection.tsx` renders the list; there is no code path that calls `get()` without an id the user tapped |
| I4 | Signing out clears the session only. | sign-out calls `adapter.signOut()` and nothing else |
| I5 | Every cloud action shows a running state immediately and disables its own trigger. | `pending` state per button, `disabled` while pending |
| I6 | A live `PomodoroRecord.session` never leaves the device and is never resurrected from a blob. | law **K-A** (never emitted), **K-B** (stripped on import), **K-D** (`prev.session` wins on restore), DB `CHECK` (never stored) |

---

## 2. Database

### 2.1 Table placement

`public.kronium_snapshots`. A dedicated Postgres schema was considered and rejected: PostgREST on Supabase
exposes `public` by default, so a private schema adds a dashboard configuration step and a `.schema()` call on the
client for **zero** additional isolation — RLS is already per-table. Isolation in a shared project therefore comes
from the table name, its policies, and the explicit grants in §2.3.

### 2.2 Migration file

`supabase/migrations/2026-12-24_kronium_snapshots.sql`. Applied by the owner through the Dashboard SQL editor or
`psql` (`/usr/bin/psql` exists on the dev machine; the `supabase` CLI is **not installed**, so `supabase db push`
is deliberately not part of this design).

```sql
create table public.kronium_snapshots (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid()
             references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  payload    jsonb not null,
  -- Derived server-side. The client cannot state the size of its own history.
  item_count int generated always as (
    case when jsonb_typeof(payload -> 'items') = 'array'
         then jsonb_array_length(payload -> 'items') else 0 end) stored,
  note_count int generated always as (
    case when jsonb_typeof(payload -> 'notes') = 'array'
         then jsonb_array_length(payload -> 'notes') else 0 end) stored,
  bytes      int generated always as (octet_length(payload::text)) stored,
  constraint kronium_blob_shape check (
    jsonb_exists(payload, 'app') and payload ->> 'app' = 'kronium'
    and jsonb_exists(payload, 'version') and payload -> 'version' = '4'::jsonb
    and jsonb_exists(payload, 'items') and jsonb_typeof(payload -> 'items') = 'array'
    and jsonb_exists(payload, 'notes') and jsonb_typeof(payload -> 'notes') = 'array'
    and (not jsonb_exists(payload, 'pomodoro')
         or (jsonb_typeof(payload -> 'pomodoro') = 'object'
             and not jsonb_exists(payload -> 'pomodoro', 'session')))
    and octet_length(payload::text) <= 524288
  )
);

create index kronium_snapshots_user_created
  on public.kronium_snapshots (user_id, created_at desc);

alter table public.kronium_snapshots enable row level security;

revoke all on public.kronium_snapshots from public, anon, authenticated;
grant select, delete          on public.kronium_snapshots to authenticated;
grant insert (payload)        on public.kronium_snapshots to authenticated;

create policy kronium_snapshots_read on public.kronium_snapshots
  for select to authenticated using (user_id = (select auth.uid()));
create policy kronium_snapshots_write on public.kronium_snapshots
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy kronium_snapshots_prune on public.kronium_snapshots
  for delete to authenticated using (user_id = (select auth.uid()));
-- No UPDATE policy and no UPDATE grant on purpose: "snapshot list, never overwrite" is a
-- database guarantee, not a client convention.

create function public.kronium_snapshots_keep30() returns trigger
language plpgsql as $$
begin
  delete from public.kronium_snapshots
   where user_id = new.user_id
     and id not in (select id from public.kronium_snapshots
                     where user_id = new.user_id
                     order by created_at desc, id desc limit 30);
  return new;
end $$;

create trigger kronium_snapshots_keep30
  after insert on public.kronium_snapshots
  for each row execute function public.kronium_snapshots_keep30();
```

Design notes, each one a decision rather than a default:

- `default auth.uid()` **without** a wrapping `(select ...)` — a scalar subquery is not allowed in a column
  `DEFAULT`. Inside a policy, `(select auth.uid())` **is** used, which is what makes Postgres cache it as an
  initplan instead of re-calling it per row.
- The `case jsonb_typeof(...) else 0` guards exist because generated columns are evaluated **before** the table
  `CHECK`; a bare `jsonb_array_length(payload -> 'items')` on a non-array throws `22023` and would mask the
  `23514` the isolation test is asserting. The `0` it yields is never observable, because such a row cannot be
  committed.
- `jsonb_exists(a, b)` function form instead of the `?` operator: same semantics, and `?` collides with parameter
  placeholders in several SQL tools — this file will be pasted into a browser editor.
- `payload -> 'version' = '4'::jsonb` is preceded by `jsonb_exists`, because a missing key makes the whole
  conjunction `NULL`, and a `CHECK` that evaluates to `NULL` **passes**.
- The trigger deletes under **invoker rights**: it only removes rows the calling user's own DELETE policy already
  permits, so no `security definer` is needed and the classic definer hole is not opened.
- **Known, accepted race:** two devices pushing concurrently can each count 30 and leave 31 rows briefly. The next
  push prunes it. A per-user advisory lock is not worth a row of history.
- **`postgres` bypasses RLS.** The table owner is exempt unless `force row level security` is set. This design
  deliberately does **not** set FORCE, so that the Dashboard remains usable for support and debugging; the
  consequence is that a `select` run in the SQL editor always shows every user's rows and that is **not** evidence
  of a hole. The only evidence is §4.3, which switches role.

### 2.3 Byte ceiling — measured, not chosen for feel

`octet_length(payload::text) <= 524288` (512 KiB). Derived from the app's own field ceilings
(`MAX_TITLE = 120`, `MAX_NOTE = 500`, `MAX_GROUP = 24` at `src/store.ts:12-14`) measured against the real
serializer (`src/store.ts:278`):

| Unit | Bytes |
| --- | ---: |
| envelope + `pomodoro` with no stat days | 143 |
| each additional stat day (bounded by `pruneDays`, `src/pomodoro.ts:180`) | +41 |
| one item with **every** field at its ceiling | +857 |
| one typical template-sized item | +271 |
| one note at 500 characters | +621 |

`bytes ≈ 143 + 41·D + 857·I + 621·N`.

Solving the ceiling for the worst-case item: `(524288 − 143 − 41·60) / 857 = 608.7` → **608 ceiling-sized items**.
At the realistic 271 B/item the same ceiling allows roughly **1,925 blocs**, which is about 80× the heaviest state
Kronium itself can produce (both templates applied = 24 blocs = 7,860 B minified). So the constraint cannot reject
legitimate data; it only rejects garbage and abuse. That is the entire job left after D6 removed the server.

**Two consequences of this measurement, both adopted:**

- The client uploads **minified** JSON and the file download keeps two-space indentation. Postgres stores
  `payload` as `jsonb`, so `octet_length(payload::text)` measures a re-serialized form; if the client sent
  indented JSON, the ceiling would be silently ~1.6× looser than the number in the SQL. Sending minified makes the
  cap mean what it says and halves the wire size.
- Because storage is `jsonb`, a stored blob is **not byte-identical** to the uploaded string (key order, duplicate
  keys, number formatting are normalized). Round-tripping is safe because restore re-parses through
  `parseImport` (`src/store.ts:304`), but it rules out any client-computed hash being re-verified server-side.

### 2.4 The one item that must be re-checked when the migration is applied

Generated columns require immutable expressions. `jsonb_typeof`, `jsonb_array_length`, `jsonb -> text`,
`case`, and the `jsonb = jsonb` comparison are immutable; **`octet_length(payload::text)` should be verified on
the actual server version**. If Postgres rejects it, the fallback is a `BEFORE INSERT` trigger assigning a plain `bytes` column — same result,
six extra lines. **The `CHECK` is not affected by this question**: a check constraint is evaluated per row at
modification time and may call stable functions, so only the *generated column* depends on immutability. If the
fallback is taken, `octet_length(payload::text)` therefore still appears in the constraint unchanged, and K-E must
assert the `bytes` assignment inside the trigger body instead of the generated column clause. This is the only place
in the design that says "confirm at apply time" instead of asserting.

---

## 3. Client

### 3.1 Blob v4 contract

`EXPORT_VERSION` (`src/store.ts:10`) goes 3 → 4, and the blob gains a `pomodoro` key:

```
{ app: "kronium", version: 4, exportedAt: <ISO>, items: [...], notes: [...],
  pomodoro: { cycle: number, presetMinutes: number, days: { "YYYY-MM-DD": {sessions, minutes} } } }
```

`buildBlob(items, notes, pomodoro)` returns the object; `serializeState()` keeps `JSON.stringify(obj, null, 2)` for
the downloaded file; the cloud path sends `JSON.stringify(obj)`.

`pomodoro` is **omitted entirely when absent — the client never emits `"pomodoro": null`.** An explicit null would
satisfy `jsonb_exists(payload, 'pomodoro')` as `true` while failing `jsonb_typeof = 'object'`, which turns a
missing field into a rejected row. "Key absent = the device's data stays" is the rule `notes` already follows at
`src/store.ts:296`.

`session` (`src/types.ts:42`: `phase`, `lengthMinutes`, `presetMinutes`, `endsAt`, `pausedRemainingMs`) is never
serialized. `endsAt` is an absolute epoch-ms stamp; replaying another device's value makes
`rollForward(pomodoro, now.getTime())` (`src/App.tsx:237`) compute nonsense and fire notification `950`
(`POMODORO_NOTIFICATION_ID`, `src/notifications.ts:212`) at a time the user never asked for. `pomodoroForBlob()` in
`src/pomodoro.ts` produces `{ cycle, presetMinutes, days }` and is the only serializer of that block.

`parseImport` accepts v1-v4. A v1-v3 file says nothing about pomodoro → `pomodoro: null` → device untouched. A file
whose `pomodoro` contains `session` gets it **dropped with a warning**, never restored:
`"Đã bỏ qua phiên pomodoro đang chạy trong file."`

### 3.2 `cloudAdapter` — the swappable seam

```ts
// src/cloud.ts — must not import @supabase/supabase-js; this file is what a future server replaces.
// Written this way in T011, which ships the identity half only. T014 appends the snapshot half:
//   list(limit): Promise<SnapshotMeta[]>;  push(blob: unknown): Promise<void>;
//   get(id: string): Promise<string>;      remove(id: string): Promise<void>;
export interface SnapshotMeta {
  id: string;
  createdAt: number;   // epoch ms from created_at
  itemCount: number;
  noteCount: number;
  bytes: number;
}
export class AuthCancelled extends Error {}   // the user closed the tab: not a failure
export class AuthError extends Error {}       // `message` is already a Vietnamese sentence, never raw SDK text

/** D2′, added by T011. Supabase splits these into separate calls; the seam keeps them as separate methods. */
export type AuthPhase =
  | "unconfigured" | "signedOut" | "pending" | "awaitingConfirmation" | "signedIn";
export interface AuthUser {
  email: string;
  /** Which path created the row, kept so the UI can word its states honestly. */
  via: "email" | "google";
}
export type SignUpOutcome = "signedIn" | "awaitingConfirmation";
export interface SignUpResult { outcome: SignUpOutcome; user: AuthUser | null }

export interface CloudAdapter {
  /** The only read, and only at cold start. Afterwards the reducer in `src/authState.ts` owns every transition. */
  restore(): { configured: boolean; user: AuthUser | null };
  signInWithGoogle(): Promise<AuthUser>;
  signUp(email: string, password: string, requireEmailConfirmation: boolean): Promise<SignUpResult>;
  signInWithPassword(email: string, password: string): Promise<AuthUser>;
  sendPasswordReset(email: string): Promise<void>;
  signOut(): Promise<void>;
}
```

An adapter holds no phase of its own. A second copy of the same fact — a mock's internal `phase` sitting beside the
React state — disagrees with the UI the first time a request fails, so `restore()` is a one-time read and every
later transition is a reducer event.

`signUp` returns a branch rather than `void` on purpose: with email confirmation enabled, Supabase answers
`{ data: { session: null }, ... }` and the account does not exist yet for signing-in purposes. An adapter that
hides that difference lets the UI be written against a flow the server does not have, which is the one way this
seam can lie.

**`awaitingConfirmation` is reachable only through `signUp`.** Nothing else enters it, and `signInWithPassword` on
an unconfirmed address is an error the adapter reports with the same one sentence as a wrong password (§1 I-rule,
law K-H) so the screen never becomes a way to enumerate which addresses are registered.

`src/cloudSupabase.ts` is the only file that imports the SDK, and the only file whose column names leak: it maps
`created_at → createdAt`, `item_count → itemCount`, etc. Nothing else in `src/` may reference Postgres column names.

`get()` must return `JSON.stringify(data.payload)` — supabase-js parses `jsonb` into a JS object while
`parseImport(input: string)` wants text.

`list()` is
`.select("id, created_at, item_count, note_count, bytes").order("created_at", { ascending: false }).order("id", { ascending: false }).limit(30)`
— the double order mirrors the trigger's tie-breaker so the visible list and the pruning order can never disagree.

**No automatic push.** Upload happens on a button press only. Nothing on the save path may touch the network, which
is I2 expressed as a call-graph rule rather than a promise.

### 3.3 Google sign-in on Capacitor (PKCE + deep link)

Client creation is **lazy**: `createClient` runs on the first cloud action, not at module load, and only when
`VITE_SUPABASE_URL` and the publishable key are both non-empty. On a clean clone or an APK built without env vars,
the app boots, the account section reads `Dịch vụ đám mây chưa được cấu hình trên bản cài này.` and every other
feature works. Calling `createClient("", "")` at import time would take the whole app down over an optional
feature, which violates I1.

```ts
createClient(url, key, {
  auth: { flowType: "pkce", detectSessionInUrl: false }, // the WebView never sees the redirect
});
```

| Item | Value |
| --- | --- |
| Scheme | `com.duzng.kronium`, read from `appId` in `capacitor.config.ts:4` — never a literal |
| Redirect URL | `com.duzng.kronium://login-callback` (Supabase format is `[SCHEME]://[HOSTNAME]`) |
| Allowlist entry | the same string, **added** to Additional Redirect URLs (§4.4) |
| Manifest | one new `intent-filter`; `launchMode="singleTask"` is **already** present at `android/app/src/main/AndroidManifest.xml:22` |

```xml
<!-- OAuth callback: Supabase redirects back into the app with ?code= -->
<intent-filter>
  <action android:name="android.intent.action.VIEW" />
  <category android:name="android.intent.category.DEFAULT" />
  <category android:name="android.intent.category.BROWSABLE" />
  <data android:scheme="com.duzng.kronium" android:host="login-callback" />
</intent-filter>
```

Flow:

1. Button press → pending state (I5).
2. `signInWithOAuth({ provider: "google", options: { redirectTo: DEEP_LINK, skipBrowserRedirect: true } })`.
   `skipBrowserRedirect` is required: without it supabase-js navigates the WebView itself, unloading the app before
   the code can be exchanged. The PKCE verifier is stored in the WebView's own `localStorage`, which is what lets it
   survive the trip through Chrome.
3. `Browser.open({ url: data.url })` — Chrome Custom Tabs, not an embedded WebView (Google blocks OAuth in embedded
   WebViews).
4. Supabase redirects to `com.duzng.kronium://login-callback?code=…`.
5. The `appUrlOpen` listener — registered **once at mount, not at button press**, and fed also by
   `App.getLaunchUrl()` at mount — parses the URL and resolves the pending sign-in.
6. `exchangeCodeForSession(code)`.
7. `Browser.close()` wrapped in `try/catch` (it can reject if the tab already closed).

`singleTask` means the existing activity receives the callback intent through `onNewIntent`, so warm and cold
delivery use the same listener. The deep link must be able to complete a sign-in **even if the promise from step 2
is long gone** — the process can be killed while Chrome is open, and on relaunch there is no awaiting caller.
Therefore the listener writes auth state directly (a reducer fed by the event), and `signIn()` only *waits* on that
state with a timeout; it is not the thing that commits the session.

`parseOAuthRedirect(raw, expected)` is a pure function in `src/authDeepLink.ts`, and the security boundary of this
feature:

- Validate `protocol === "com.duzng.kronium:"`, `host === "login-callback"` and
  `pathname === "" || pathname === "/"` **before** branching on `?error=` — an attacker-controlled URL must not be
  able to influence which message the app shows.
- **Never compare `url.origin`.** Measured: for a custom scheme `origin` is the string `"null"`, so an origin
  check is both useless and a false-comfort. (Measured on Node v26.15.1; `URL` is spec-defined here.)
- Reject when `searchParams.getAll("code").length !== 1`, then `.trim()` the value and reject if empty. This covers
  both a duplicated `code` smuggled into one query and `?code=%20`.
- If both `code` and `error` are present, treat it as an error; a response that carries two answers has answered
  neither.
- `?error=access_denied` → `AuthCancelled` with the decoded `error_description` (used only for the log line, never
  interpolated into a Vietnamese sentence the app pretends authored).
- Unparseable input → reject, do not throw.

The single-use property of an authorization code (exchanging twice fails) is enforced by the **listener** in
`src/cloudSupabase.ts`: it consumes the pending sign-in exactly once and drops any further `appUrlOpen` carrying a
code when no sign-in is pending.

### 3.4 Push

`buildBlob` → `JSON.stringify` → `adapter.push`. On error: one toast, schedule untouched, button returns to idle.
There is no retry queue and no background attempt.

### 3.5 Restore

```ts
const text = await adapter.get(id);
const parsed = parseImport(text);           // same guard an imported file passes
if (parsed.error) { /* toast, stop */ }
setItems(parsed.items);                     // effect at src/App.tsx:218-227 does saveItems + syncNotifications
setNotes((prev) => parsed.notes ?? prev);   // own effect at src/App.tsx:230
setPomodoro((prev) => mergeRestored(prev, parsed.pomodoro));
```

**Do not call `syncNotifications` here.** `src/App.tsx:218-227` is a `useEffect` on `[items, pushToast]` that
already calls `saveItems(items)` then `syncNotifications(items)`; calling it by hand would run the sweep twice —
about 142 framework calls for a full schedule on the notification bridge's single handler thread, and the second
sweep can interleave with the first. The invariant "restore must re-arm alarms" is satisfied **through state**,
and this sentence is the reason the code looks like it is missing a call. The existing manual escape hatch is the
`Đồng bộ lại báo thức` button, whose direct call lives at `src/App.tsx:414`.

If `syncNotifications` fails partway, the data is already committed locally and only the alarms are stale: show the
same hint text the manual button uses, and do **not** roll the restore back.

`mergeRestored(prev, restored)` in `src/accountState.ts`:

- `restored === null` (older snapshot) → return `prev` unchanged.
- otherwise → `{ ...restored, session: prev.session }`, using the **functional updater** so that a session which
  started, ticked, or finished while `await adapter.get(id)` was in flight cannot be clobbered by a `prev` captured
  before the await.
- `days` is **replaced**, not merged, because restore means "put this device back into that state". The confirm
  sheet must say what that costs: sessions recorded after that snapshot's `created_at` will be lost.
- A running local session survives untouched; the sheet adds
  `Đang có phiên tập trung chạy — phiên đó vẫn được giữ.` when `prev.session` is non-null.

Known cost, recorded because T007 made it measurable: with T008 still open, restoring a 24-bloc snapshot triggers a
full cancel-and-reschedule sweep of roughly 71 entries. Slow, not wrong; T008 remains the place it gets fixed.

### 3.6 Session storage and expiry

supabase-js persists the session in the WebView's `localStorage` under its own `sb-<ref>-auth-token` key, so
sign-in survives an app restart. Stated plainly rather than discovered later: **that store is plaintext**, so
whoever has the unlocked device and `adb backup` can read a refresh token. Mitigations that actually apply are that
the publishable key is worthless outside RLS and access tokens are short-lived; the available upgrade is a custom
`storage` adapter backed by `@capacitor/preferences`. Deferred, listed in §5.

When the Android WebView is frozen in the background the auto-refresh timer may miss its window, so the first cloud
call after a resume can 401. The adapter retries **exactly once** through `refreshSession()` and then reports. An
`AuthSessionNotFoundError` after a process kill returns the UI to "not signed in" with a neutral message — no red
toast, and no local write.

### 3.7 UI

Split by D2′ across two rows. **T011** owns the identity half and the sheet; **T014** owns the snapshot list and
the four cloud verbs, which need a server before they can be honest.

One new section **Tài khoản** in `src/components/SettingsPanel.tsx`, placed under the existing **Giao diện** block
(the `h4` at `src/components/SettingsPanel.tsx:77`). New files `src/components/AccountSection.tsx` and
`src/components/AuthSheet.tsx`. The section holds status and buttons only; every field lives in the sheet, because
that is how this repo already treats any multi-field form (`ItemSheet`, `TemplateSheet`) and a `SettingsPanel`
carrying two forms plus a snapshot list triples its length. The sheet reuses the shell from
`src/components/ItemSheet.tsx`: the `bg-scrim` button, `animate-sheet-in`, `min-h-[92dvh]`, `rounded-t-3xl`,
`Field`, `inputClass`, `min-h-11`.

- Unconfigured: `Dịch vụ đám mây chưa được cấu hình trên bản cài này.` — rendered by the mock as the `unconfigured`
  phase so the state exists in code before T013 can produce it.
- Signed out: `Lịch của bạn chỉ nằm trên máy này.` + `Đăng nhập bằng Google` + `Dùng email`.
- Awaiting confirmation: `Kiểm tra hộp thư để xác nhận email.`
- Signed in: the account email, then — T014 — `Tải lên ngay`, `Danh sách bản lưu (n)`, `Đăng xuất`.
- Snapshot row: `12 thg 6 · 21:40 — 24 bloc · 5 ghi chú · 7,9 KB`, rendered from `created_at`, `item_count`,
  `note_count`, `bytes`.
- Row tap → confirm sheet naming what will be replaced, then `Khôi phục`. **Xoá** is a separate button with its own
  confirmation, and deleting one snapshot must never look like signing out.
- Empty list: `Chưa có bản lưu nào.` Offline/network error: `Không gọi được dịch vụ đám mây. Lịch trên máy vẫn nguyên.`
- Pending: label switches to `Đang tải lên…` / `Đang mở Google…` / `Đang gửi…` and the control is disabled (I5).
- Wrong credentials — one sentence for a missing account and a bad password alike:
  `Email hoặc mật khẩu không đúng.` Law **K-H** is what keeps it one sentence.
- Password reset answers the same way whether or not the address exists:
  `Nếu tài khoản tồn tại, chúng tôi đã gửi liên kết đặt lại.`
- Every T011 screen carries `MÔ PHỎNG — chưa có máy chủ. Không có dữ liệu nào rời máy.`, because an in-memory mock
  that looks like an account system is how a user ends up trusting a backup that does not exist.

### 3.8 Dependency and file delta

New deps: `@supabase/supabase-js`, `@capacitor/browser`, `@capacitor/app` — none present today (`package.json:16-21`
lists only the two Capacitor core packages, local notifications, and React).

| Action | Files |
| --- | --- |
| New | `supabase/migrations/2026-12-24_kronium_snapshots.sql`, `supabase/tests/rls_isolation.sql`, `src/cloud.ts`, `src/cloudSupabase.ts`, `src/authDeepLink.ts`, `src/accountState.ts`, `src/components/AccountSection.tsx`, `tools/cloud-laws.mjs`, `tools/blob-size.mjs`, 4 task docs |
| Modified | `package.json`, `src/store.ts`, `src/pomodoro.ts`, `src/App.tsx`, `src/components/SettingsPanel.tsx`, `android/app/src/main/AndroidManifest.xml`, `tsconfig.json`, `README.md`, `docs/TASKS.md`, `.github/workflows/build-apk.yml` |

`npx cap sync android` is required after adding the two plugins. Measured blast radius: the synced web assets are
**not** tracked (`git ls-files android/app/src/main/assets/public` → 0 files) and `dist/` is gitignored, but
`android/app/capacitor.build.gradle` and `android/capacitor.settings.gradle` **are** tracked, so those two files
will legitimately appear in the T011 diff. CI already runs `npx cap sync android` as its own step, so the workflow
needs no change for the sync itself.

Env for CI: `VITE_SUPABASE_URL` and the publishable key become Actions variables passed to the build step. Locally
they go in `.env.local`, which is already ignored by `.gitignore:4` (`*.local`) — no gitignore edit needed. Honest
framing, because it changes what "secret" means here: Vite inlines `VITE_*` into the bundle, so anyone who unpacks
the APK reads the key regardless. Keeping it out of git protects **history and diffs**, not the binary; the data is
protected by RLS and the grants, which is exactly why D6 is acceptable at all.

---

## 4. Verification

### 4.1 Law harness location — a convention change (D8)

`docs/tasks/T006-toast-swipe-dismiss.md:136` records the previous convention: the law script lived at
`/tmp/kronium-t006-laws.cjs`, *"outside the repo like T001/T004/T005's"*. `/tmp` on this machine is **tmpfs**
(verified with `findmnt -no FSTYPE /tmp`), so those scripts no longer exist; only their assertion counts survive,
inside task prose. For a feature whose central pure function parses a URL handed back by a browser, an
uncommitted gate protects nothing against the refactor that comes later.

Therefore: **`tools/cloud-laws.mjs`, run by `npm run check:cloud`, committed.** It stays a local gate — CI is not
made the arbiter of correctness here, both because `.github/workflows/build-apk.yml` has no test job today and
because Actions on this account has a recent billing-block history.

How it loads `src/*.ts` — measured, since this decides what T009 may touch:

- The dev shell runs **Node v26.15.1**; CI pins **24** (`node-version: 24`). Both have TypeScript type-stripping
  enabled by default, so `await import("./src/store.ts")` parses TS without flags or a build step.
- It currently **fails** for `store.ts` with `ERR_MODULE_NOT_FOUND` on `file:///…/src/theme`, because
  `src/store.ts:2-3` use extensionless runtime imports (`"./theme"`, `"./time"`), which Vite resolves and Node
  does not.
- Fix, inside T009: add explicit `.ts` extensions to runtime import specifiers in the modules the laws import.
  `tsconfig.json:6` is `moduleResolution: "bundler"`, and TypeScript requires `allowImportingTsExtensions: true`
  for that — safe here because `noEmit: true` is already set (`tsconfig.json:16`). Verification gate for the change:
  `npm run typecheck` and `npm run build` must both pass; **if either fails, fall back to route (b)**: laws assert
  over the *text* of `src/store.ts` for K-A/K-B instead of importing it, and K-C..K-F stay real executable imports.
- `types.ts` needs no change: it is interfaces only, so `import type` lines are erased at load time and never
  resolve on disk. That is why `src/authDeepLink.ts` and `src/accountState.ts` are specified as **dependency-free
  modules** — no runtime relative imports at all — so their laws work regardless of how the store question lands.
- `tools/cloud-laws.mjs` sits outside `include: ["src"]`, so it is not typechecked. `tsc --noEmit` must stay green
  without it.

Output format follows the existing house style: one `PASS`/`FAIL` line per assertion, a final `PASS=n FAIL=m`,
exit code `m`. No assertion library. Each law is paired with the mutation that proves it bites, applied to a
throwaway copy as in T006.

### 4.2 Pure law matrix

Totals are not pre-declared — the count is whatever the matrix yields; the gate is `FAIL=0`.

| Group | Subject | Assertions | Mutant that must be caught |
| --- | --- | --- | --- |
| **K-A** | `buildBlob` / `pomodoroForBlob` / `serializeState` | version always `4`; the key `pomodoro` is **absent or an object, never null**; `session` appears nowhere in the emitted string at any depth; minified and indented forms `JSON.parse` to a deep-equal object; `items`/`notes` always arrays | serialize the whole record instead of `pomodoroForBlob(...)` → K-A fails |
| **K-B** | `parseImport` over the v1→v4 matrix | v1/v2/v3 behavior unchanged; v4 with `pomodoro` restores `{cycle,presetMinutes,days}`; v4 **without** `pomodoro` yields `null` (device untouched, same rule as `notes` at `src/store.ts:296`); v4 **with** `session` inside it strips the session and emits the Vietnamese warning; `slotNumber` re-assignment law still holds | let `session` through → K-B fails |
| **K-C** | `parseOAuthRedirect` | the 9 cases in §3.3, each asserting the *reason*, not just the outcome; host/path/protocol validation proven to run **before** any `error` handling (a forged `https://evil.example/?error=x` must be rejected as a bad origin, never surfaced as a cancel) | drop the host check → K-C fails |
| **K-D** | `mergeRestored(prev, restored)` | `session` always comes from `prev`; a `prev` whose session changed during the await is not frozen; `days` replaced wholesale; `restored === null` → `prev` verbatim; **`restored` changing `presetMinutes`/`cycle` while `prev.session` is running → the live session keeps its own `lengthMinutes`/`presetMinutes` and is not rewritten from the snapshot's preset** | rebuild `session` from `restored.presetMinutes` → K-D fails |
| **K-E** | text of `supabase/migrations/*.sql` | `default auth.uid()` with no subquery; `grant insert (payload)` present; `order by created_at desc, id desc`; `limit 30`; `<= 524288`; `jsonb_exists(payload, 'version')`; no `update` privilege anywhere | `limit 30` → `31` → K-E fails |
| **K-F** | secrets + import graph | no `service_role`, no `sb_secret_`, no bare JWT `eyJ…`, no hardcoded `https://*.supabase.co` inside `src/**`; no cloud module imports `src/notifications.ts` | import `cancel` into `cloudSupabase.ts` → K-F fails |

K-E's ban on `update` is **scoped to `GRANT …;` statements, matched case-insensitively** — a blanket text search
would fire on prose comments and on `for update`, and a law that cries wolf gets deleted.

K-E and K-F read **tracked files**, so they inspect the working tree: run them **after `git add`**, and paste into
the task doc the output that corresponds to the staged content. (This is the failure mode that already bit the
sibling repo once: an untracked file made a tracked-file law read green.)

### 4.3 Two-user isolation test — `supabase/tests/rls_isolation.sql`

One transaction, everything rolled back, so it is safe to run against a shared project. Prerequisite checks first,
because a shared project may already own `auth.users` triggers that fire on the throwaway inserts:

```sql
select tgname from pg_trigger
 where tgrelid = 'auth.users'::regclass and not tgisinternal;   -- expect: none, or a known list

select column_name, is_nullable, column_default
  from information_schema.columns
 where table_schema = 'auth' and table_name = 'users'
   and column_name in ('id','email','instance_id','aud','role') order by 1;
```

Then, inside `begin; … rollback;`: insert two throwaway `auth.users` rows, seed one snapshot per user, and for each
case `set local role <r>; set local request.jwt.claims = '{"sub":"…","role":"…","aud":"…","exp":4102444800}';`.
`SET LOCAL ROLE authenticated` plus the `request.jwt.claims` GUC is precisely how PostgREST sets up a session, so
the RLS path is exercised without any network.

Assertions are keyed on **SQLSTATE**, never on the English message text:

| # | Action | Expected |
| --- | --- | --- |
| 1 | A selects | exactly A's rows, not 2 |
| 2 | B selects A's row by `id` | 0 rows |
| 3 | A inserts naming `user_id` = B | `42501` (column privilege — this fires **before** RLS, so it is a stronger proof than a policy violation) |
| 4 | `anon` selects | `42501 permission denied` (from the `revoke`, not from a policy) |
| 5 | `anon` inserts | `42501` |
| 6 | A updates `payload` | `42501` — immutability is a grant fact, not a policy absence |
| 7 | A inserts `(payload)` only, as `authenticated` | succeeds, and `user_id` equals A's uuid, and `created_at`/`id` are server-assigned; `item_count`/`note_count`/`bytes` match the blob |
| 8 | A deletes B's row | succeeds with **0 rows affected** (not an error) |
| 9 | A inserts 31 rows, some within the same second | 30 remain, the survivor set is deterministic (tie-breaker `id desc`), and **B's rows are untouched** — this also re-proves the trigger still runs under the tightened `grant select, delete` |
| 10 | `{"app":"other", …}` and an `items` object instead of array | `23514` check violation, **not** `22023` |

What this test cannot show, and what therefore stays in §4.5 rather than being quietly dropped: whether a real
GoTrue token is accepted by PostgREST, `Prefer`/`limit` behaviour, and anything about the OAuth handshake.

### 4.4 Provisioning — owner-only, existing project

Supabase (project already exists; **nothing here creates one**):

1. Determine which key style is live — `sb_publishable_…` vs a legacy `anon` JWT. This decides the header value the
   client sends; it does **not** decide access, RLS does. `curl -s "$URL/rest/v1/" -H "apikey: $KEY"` returns the
   OpenAPI list of **exposed** tables, which is the cheapest way to see both what the API key reaches and how many
   other apps' tables share that surface.
2. Inventory what a shared project already has, before touching it:
   `select tablename, (select not c.relrowsecurity from pg_class c where c.relname = t.tablename) as rls_off from
   pg_tables t where schemaname = 'public';` — any `rls_off` row is a **pre-existing** condition this feature
   neither causes nor fixes, and it belongs in the task doc as an observation.
3. `Authentication → Providers → Google`: enable and register the client id (and secret if the provider page asks).
   If another app in this project already uses the Google provider, **read what is configured and append; do not
   overwrite.**
4. `Authentication → URL Configuration`: **add** `com.duzng.kronium://login-callback` to Additional Redirect URLs.
   **Do not change Site URL** — in a shared project it belongs to whatever app is already there.
5. Keep `Skip nonce check` off until a concrete nonce error appears; enabling it preemptively removes a check
   without evidence.
6. Apply the migration (§2.2), resolving the §2.4 immutability question at apply time.
7. Run `rls_isolation.sql`; paste the `PASS/FAIL` output into the task doc. Remember a plain `select` in the editor
   runs as the table owner and therefore bypasses RLS — that is not a finding.

Google Auth Platform console:

8. Consent screen type **External**. While it stays in **Testing**, only addresses listed under **Test users** can
   sign in — add the owner's account **and** every account used for the two-device QA `C-F`. The symptom of missing
   this is `access_denied` right after account selection, which looks exactly like a redirect misconfiguration.
9. Scopes `openid`, `.../userinfo.email`, `.../userinfo.profile`.
10. OAuth client of type **Web**; its Authorized redirect URI is **copied** from the Google provider page (Supabase's
    own `/auth/v1/callback`) rather than typed. **No Android client and no SHA-1 fingerprint are needed for this
    path** — those belong to the native `signInWithIdToken` route that D2 cut. If a native Google button is ever
    added, the pinned debug keystore (which CI regenerates per run today, `android/app/build.gradle` has no
    `signingConfigs`) becomes a prerequisite again. Never commit a keystore.
11. Expect two cosmetic costs that code cannot fix: without a custom domain the consent screen shows
    `<project-ref>.supabase.co`, and brand verification takes business days.

### 4.5 Real-device QA — `C-A` … `C-J`

Prefixed with `C-` (cloud) so they cannot be confused with the T006/T007 device checks already labelled A-G.

| ID | Action | Expected | What automation cannot prove |
| --- | --- | --- | --- |
| **C-A** | Start sign-in, let Chrome sit open, swipe-kill the app, finish in Chrome | app launches and lands signed in | cold `getLaunchUrl()` + `singleTask` delivery |
| **C-B** | Close the tab on the account chooser | no red toast, `AuthCancelled` is not a network error, app still usable | Chrome's own dismissal path |
| **C-C** | Airplane mode, press `Tải lên ngay` | error toast; schedule still editable; **alarms still fire on time** | I1 + I2 against the only environment that has real alarms |
| **C-D** | Sign in, then force a session whose access token is expired | one `refreshSession()` retry, then success, or a clean "not signed in"; never lost data | real token lifetime — shorten/observe it via the project's JWT expiry setting in the Dashboard instead of waiting two days |
| **C-E** | Restore an older snapshot **while a pomodoro session is running** | session keeps ticking and `950` still fires at its original time; restored blocs ring, dropped blocs **stop** ringing | sound coming out of a phone |
| **C-F** | Account A pushes, sign out, account B signs in | B's list is empty | RLS through a genuine GoTrue token; §4.3 proves the policies, `C-F` proves the tokens PostgREST actually accepts — **they complement each other, neither replaces the other** |
| **C-G** | Push 31 times | list shows 30, oldest gone | same-second ordering is **already** guaranteed by assertion 9 of §4.3, so this run only checks the UI count |
| **C-H** | Sign out with data on the device | schedule, notes, pomodoro stats and all alarms unchanged (I4) | that sign-out does not secretly reach into local state |
| **C-I** | Delete one snapshot from the list | its own confirmation, then that row only; the others and local data survive | that delete ≠ sign-out ≠ clear device |
| **C-J** | Unpack the debug APK and grep its assets | no `service_role`, no `sb_secret_`; if an `eyJ…` string is present, decode it and confirm `role` is `"anon"` (a legacy key is expected to be inlined and is not itself a defect) | what a shipped artifact actually leaks |

Also record, as notes rather than gates: the Android "Open with" chooser on first callback, a device without Chrome
Custom Tabs, and notifications revoked by hand.

---

## 5. Out of scope, and known risks

Not in v1: two-way/realtime sync, ~~email + password and password reset~~ (**moved back in by D2′ on 2026-12-25 —
the UI ships in T011, the real `signUp` / `signInWithPassword` / `resetPasswordForEmail` calls ship in T013**),
client-side encryption, auto-push on save, any server (D6), the notification-delta work already tracked as T008.
Still not in v1 after D2′: email deliverability testing (the mailer is the owner's Supabase project, not this
repo), 2FA, in-app password change, and any "continue as guest" state beyond the default signed-out one.

Risks accepted with eyes open:

- The publishable key ships inside the APK. By design; RLS and the grants are the control, not secrecy.
- The Supabase session lives in plaintext `localStorage` in the WebView. Upgrade path in §3.6.
- With no server, payload validation stops at what `jsonb` and one `CHECK` can express. Shape errors are caught at
  the same place import errors are: `parseImport` on restore.
- An unverified Google consent screen shows `<ref>.supabase.co` to users.
- A shared project may already expose other apps' tables without RLS (§4.4 step 2).
- Restore triggers a full notification sweep until T008 lands.

---

## 6. Task split (to be cut only after the owner's QA gate)

| ID | Task | Gate |
| --- | --- | --- |
| T010 *(was T009 in this table)* | Blob v4: `buildBlob`/`pomodoroForBlob`, `EXPORT_VERSION` 4, `parseImport` matrix, `.ts` specifiers | **landed** — merged `f10a66a`, K-A + K-B green, `tools/cloud-laws.mjs` committed. Row reads `REVIEW` for a phone read of the file. |
| T011 | **Auth UI on a mock adapter** (D2′): `src/cloud.ts`, `src/authState.ts`, `src/authMock.ts`, `AccountSection.tsx`, `AuthSheet.tsx`, wired under **Giao diện** in `SettingsPanel.tsx` | K-G + K-H + K-I green; `tools/verify.sh` 0 failures; the sheet driven in a browser |
| T012 *(was T010)* | Migration + grants + RLS + retention trigger + `rls_isolation.sql` | §4.3 run on the real project, output in the doc; K-E green after staging |
| T013 *(was T011)* | `cloudSupabase.ts` + OAuth PKCE + deep link + manifest intent filter + the three deps | K-C + K-F green; `npx cap sync android`; `C-A`/`C-B`/`C-D`/`C-J` |
| T014 *(was T012)* | Cloud actions UI: push, list, restore, delete, sign-out against the real adapter | K-D green; `C-C`/`C-E`/`C-F`/`C-G`/`C-H`/`C-I` |

The renumbering is not cosmetic: `src/cloud.ts` was drawn in §3.2 without an email/password method, so T011 widens
that interface now, while it is still the only consumer, rather than in T013 with the adapter behind it. T011 ships
no network call, so the mock's contract is what T013 has to satisfy — a method T013 needs but T011 never renders is
caught as a type error, not in the field.

No row touches `src/notifications.ts`, so none of them waits on T008; K-F is what makes that a code fact rather
than a claim. `docs/TASKS.md` gains rows in this order. README's opening line ("fully offline on Android") is
rewritten in **T014**, not T011: a mock adapter moves no bytes, so the sentence is still literally true while only
the UI exists.

---

## Appendix — reproduction

```bash
node tools/blob-size.mjs              # per-unit bytes: 143 / +41 / +857 / +271 / +621  (see note below)
findmnt -no FSTYPE /tmp               # tmpfs  -> why laws move into the repo (D8)
node --version                        # v26.15.1 locally; build-apk.yml pins 24
node --input-type=module -e 'await import("./src/store.ts")'   # ERR_MODULE_NOT_FOUND on ./theme
git ls-files android/app/src/main/assets/public | wc -l        # 0 -> cap sync output is not tracked
```

`tools/blob-size.mjs` is **part of the deliverable**: the §2.3 ceiling is only defensible while the measurement that
produced it can be re-run, and the script that produced it currently sits in `/tmp`, which this section itself
proves is volatile. T009 moves it into `tools/` alongside the law harness. Its shape: build an item/note with every
field at its `src/store.ts:12-14` ceiling, `JSON.stringify` it in both forms, print `Buffer.byteLength`.
