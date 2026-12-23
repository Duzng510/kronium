# TNNN: <imperative title>

- **Status:** TODO | DOING | REVIEW | DONE (DONE cites `main` @ `<merge sha>`, law 1)
- **Branch:** `<type>/tNNN-<slug>` **Profile:** `Mobile` | `UI app (web)` **Depends:** <TMMM or none>
- **Agent scope:** <may push branch and open PR | analysis only> (law 10)

## Goal

One or two sentences: what changes for whom, and why now.

## Out of scope

What this task deliberately does not touch.

## Plan

1. <step>, naming the files or modules it touches.
2. <step>

## Risk and rollback

- Irreversible steps: <migration, delete, deploy, none>
- Undo: <exact command, or "none, backup X verified by restore"> (law 19)
- New dependency, secret or ADR needed: <none | named yes | docs/adr/NNNN>

## Evidence

- RED before GREEN: <the real case broken, the failing output, then reverted> (law 4)
- Gate output on a clean clone: <pasted tail of `npm run build` / the APK workflow log> (laws 3, 6)
- Manual check, if any: <what was observed, not "works">

## Done when

Every box in Definition of done is true; the PR link and merge sha are filled in above.
