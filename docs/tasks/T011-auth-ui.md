# T011: Build the account UI against an in-memory adapter

- **Status:** REVIEW
- **Branch:** `feat/t011-auth-ui` **Profile:** `UI app (web)` **Depends:** T010 (shares `tools/cloud-laws.mjs`)
- **PR:** [PR #14](https://github.com/Duzng510/kronium/pull/14)
- **Agent scope:** may push branch and open PR (law 10). The merge and the row's status stay the owner's: a landing
  citation only becomes true after the merge, so `DONE` is written by a later sweep commit, never inside this PR.

## Goal

A person opening Settings sees a **Tài khoản** block and can reach a sign-in / sign-up / password-reset sheet,
with Google and email+password both present, without any network call happening. It exists so the flow can be
driven and argued with before T012 spends a migration and T013 spends a dependency on it.

## Out of scope

No dependency, no `supabase/` directory, no `AndroidManifest` intent-filter, no deep-link parser, no
`src/cloudSupabase.ts`, no snapshot verbs (`list`/`push`/`get`/`remove`). `README.md` still says "fully offline"
and stays true: nothing leaves the device in this task. The real email-confirmation policy, the project's
duplicate-signup enumeration behaviour and the RLS rows are T012/T013 questions.

## Plan

1. `src/cloud.ts` — the seam: `CloudAdapter`, `AuthUser`, `AuthPhase`, `SignUpResult`, `AuthError`, `AuthCancelled`.
   Imports nothing, so law K-G can hold it there.
2. `src/authState.ts` — the reducer, the field rules and every user-visible sentence, with no React and no DOM.
   `BAD_CREDENTIALS` is deliberately the only sign-in refusal (law K-H).
3. `src/authMock.ts` — an adapter that answers from a `Map` and never touches storage; the Google trip stays open
   until `settleGoogle`, mirroring §3.3 where the deep-link listener, not `signIn()`, commits the session.
4. `src/useAccount.ts` — the five verbs plus `close()`, kept out of `App.tsx` (553 lines and four other jobs).
5. `src/components/AuthSheet.tsx`, `src/components/AccountSection.tsx` — the ItemSheet shell reused verbatim
   (scrim button, `animate-sheet-in`, `max-h-[92dvh]`, `rounded-t-3xl`, `Field`, `min-h-11`), mounted from
   `SettingsPanel.tsx` and `App.tsx`.
6. `src/authState.test.ts` — reducer transitions, the validators, the mock contract.
7. `tools/cloud-laws.mjs` — K-G/K-H/K-I, seven mutants of this task's files (M-G1, M-G2, M-H1, M-H2, M-I1, M-I2,
   M-I3) alongside the six from T010.

## Risk and rollback

- Irreversible steps: none. The task adds files and three call sites; the schedule storage format is untouched.
- Undo: `git rm src/cloud.ts src/authState.ts src/authMock.ts src/useAccount.ts src/authState.test.ts
  src/components/AuthSheet.tsx src/components/AccountSection.tsx` and revert `App.tsx`, `SettingsPanel.tsx`,
  `icons.tsx`, `tools/cloud-laws.mjs` (law 19). No data to restore because none was written.
- New dependency, secret or ADR needed: none. `docs/adr/` still does not exist; the decisions live in the spec.

### Flagged for the owner

- `MIN_PASSWORD = 6` is **proposed, not measured**: it is Supabase's project default, chosen so client and server
  agree without a second decision. Raising it means moving the Dashboard setting with it in T013.
- `MAX_PASSWORD = 72` is the bcrypt ceiling and is enforced in **UTF-8 bytes**, so a 40-character Vietnamese
  password is rejected rather than silently truncated by the server. Derived from GoTrue's hashing, not observed
  against this project yet.
- Whether the real project enumerates on a duplicate sign-up is unknown. `src/authMock.ts` answers a taken address
  exactly like a free one; if the project turns out to return "already registered", the UI still must not show it.
- `@react-oauth/google` was weighed and not taken: a Chrome Custom Tab plus the `appUrlOpen` listener (§3.3) is the
  path a real APK needs anyway, and the library only serves a browser redirect this app does not have. T013 decides.

## Evidence

- RED before GREEN: three times, all real.
  1. `npm run typecheck` failed with 4 errors in `src/useAccount.ts` because `SignUpResult.user` was a nullable
     field rather than a discriminated branch; clean once `src/cloud.ts` made the union carry the shape.
  2. The first browser pass showed **no validation hints at all** after pressing *Tạo tài khoản*: Chrome's native
     `type="email"` check intercepted the submit and popped its own English bubble ("Please include an '@' in the
     email address") over the app's Vietnamese one. Fixed with `noValidate` on the form, and pinned by the seventh
     K-I assertion plus mutant M-I3, which strips the attribute and goes red. A source-text law could not see this
     defect — only driving the sheet could.
  3. `tools/verify.sh` reddened once on `tsc --noEmit` for an unused test constant, then ran green.
  Law evidence is the mutation block: 7 of the 13 mutants target this task's files, and each one has to turn its
  group red — a law that stayed green against its mutant guards nothing.
- Gate output: `bash tools/verify.sh` → `SUMMARY: 10 checks, 0 failure(s)`, exit 0; 86 vitest tests (58 before this
  task); `tools/cloud-laws.mjs` `PASS=69 FAIL=0` — the 56 assertions named below (18 K-A + 22 K-B + 4 K-G + 5 K-H +
  7 K-I) plus the 13 mutants, each of which has to redden its own group; bundle
  315410 B raw / 95126 B gzip. The four standing `GAP` lines are unchanged: no linter, no component/e2e
  environment, no device smoke, no size budget. (laws 3, 6)
- Manual check, in a real browser (`npm run dev`, Chromium at **819 CSS px** — not a 390 px phone viewport, which
  this machine cannot emulate; the sheet is `max-w-md`, so its own measure is unaffected, but the phone pass stays
  open with the rest of the `Mobile` minimum). Observed by DOM assertion plus one screenshot:
  - Settings shows **Tài khoản** between *Giao diện* and *Thời gian biểu mẫu*, reading
    "Lịch của bạn chỉ nằm trên máy này." with the mock badge.
  - Bad address + short password + mismatched confirm → three Vietnamese hints, submit blocked, no request.
  - Sign-up with confirmation on → `awaitingConfirmation` inline and in the section line, toast
    "Đã gửi email xác nhận".
  - Sign-in for an address that does not exist → exactly one node: "Email hoặc mật khẩu không đúng."
  - Sign-up with confirmation off as `LAN@truong.edu.vn` → signed in as `lan@truong.edu.vn`, the sheet closed
    itself, and the section offers only *Đăng xuất*.
  - Google → the settle row appears and both action buttons disable; *Người dùng huỷ* leaves no alert and no toast;
    *Thành công* signs in as `tai.khoan.demo@gmail.com`.
  - *Đăng xuất* → back to "Lịch của bạn chỉ nằm trên máy này.", toast says the schedule is untouched.
  - *Quên mật khẩu* → toast "Đã gửi liên kết đặt lại", phase unchanged, no error node.

## Done when

Every box in Definition of done is true; the PR link and merge sha are filled in above.

- [x] The seam imports nothing and law K-G proves it.
- [x] No auth file can reach storage, and the blob keys are unchanged (K-H).
- [x] Every string a person can read is Vietnamese and lives in `src/authState.ts` (K-I).
- [x] `tools/verify.sh` reports 0 failures.
- [x] The sheet was driven in a browser, not only typechecked.
- [ ] Merged by the owner; this row then cites `main` @ `<merge sha>` (law 1).
