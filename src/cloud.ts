/**
 * The cloud seam. One file holds every type a backend has to satisfy, so swapping PostgREST for a server later
 * replaces exactly one implementation and nothing here — see
 * docs/superpowers/specs/2026-12-24-kronium-cloud-backup-design.md §3.2.
 *
 * This file imports nothing at all, on purpose. Law K-G in `tools/cloud-laws.mjs` fails the build if an import
 * appears: it is what keeps the module loadable in plain Node, which is how the laws can read it, and it is the
 * difference between a seam and a file that merely looks like one.
 */

export type AuthPhase =
  | "unconfigured"
  | "signedOut"
  | "pending"
  | "awaitingConfirmation"
  | "signedIn";

export interface AuthUser {
  email: string;
  /** Which path created the row. Kept so the UI can word the sign-out confirmation honestly. */
  via: "email" | "google";
}

/** The person closed the browser tab. Not a failure, so it never reaches a toast. */
export class AuthCancelled extends Error {
  constructor(message = "Đã huỷ đăng nhập") {
    super(message);
    this.name = "AuthCancelled";
  }
}

/**
 * An adapter reports a user-facing refusal by throwing this, with `message` already a Vietnamese sentence from
 * `src/authState.ts`. The distinction is load-bearing: an SDK that rejects with `"Failed to fetch"` or
 * `"Invalid login credentials"` must not have its text rendered, so anything that is not an `AuthError` and not
 * an `AuthCancelled` collapses to `NETWORK_LINE` at the call site.
 */
export class AuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AuthError";
  }
}

/**
 * Discriminated, not a struct with a nullable field: the caller has to handle the branch where there is no session
 * before it can read an email, so the awaiting-confirmation screen cannot be reached with a user in hand.
 */
export type SignUpResult =
  | { outcome: "signedIn"; user: AuthUser }
  | { outcome: "awaitingConfirmation"; user: null };

/**
 * The identity half, which is all T011 has to say. T014 appends `list` / `push` / `get` / `remove` here once the
 * `kronium_snapshots` table exists; declaring them now would mean an adapter whose every method throws.
 *
 * `restore` is the only read, and only at cold start: a real adapter answers it from the persisted supabase-js
 * session (§3.6), the mock answers `{ configured: true, user: null }` forever. Every transition after that is
 * owned by the reducer in `src/authState.ts` — an adapter that also tracked a phase would be a second copy of the
 * same fact, and the two would disagree the first time a request failed.
 */
export interface CloudAdapter {
  restore(): { configured: boolean; user: AuthUser | null };
  signInWithGoogle(): Promise<AuthUser>;
  signUp(email: string, password: string, requireEmailConfirmation: boolean): Promise<SignUpResult>;
  signInWithPassword(email: string, password: string): Promise<AuthUser>;
  sendPasswordReset(email: string): Promise<void>;
  signOut(): Promise<void>;
}
