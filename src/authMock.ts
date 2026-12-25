import { AuthCancelled, AuthError } from "./cloud.ts";
import type { AuthUser, CloudAdapter, SignUpResult } from "./cloud.ts";
import { BAD_CREDENTIALS, NETWORK_LINE } from "./authState.ts";

/**
 * The adapter T011 runs against: no network, no dependency, and no storage of any kind. Accounts live in a Map
 * owned by the adapter, so a page reload signs you out — which is the honest behaviour for a scaffold and the
 * reason the screens carry `MOCK_BADGE`. `src/authMock.ts` is deleted by T013, not evolved.
 *
 * It is written against the contract a real GoTrue answers rather than the one that is convenient to simulate,
 * because a mock that hides a branch teaches the UI a flow the server does not have:
 *
 * - `signUp` returns *why* it succeeded. With email confirmation on, Supabase answers `session: null` and the
 *   account cannot sign in yet, so `awaitingConfirmation` is a real destination, not a nicety.
 * - An email that is already registered answers exactly like a fresh one. A "tài khoản này đã tồn tại" branch
 *   would make the sign-up form a directory of Kronium users. Whether the real project enumerates is a T013
 *   dashboard question, and the UI has to stay neutral under either answer.
 * - `signInWithPassword` collapses unknown address, wrong password and unconfirmed address into one sentence.
 * - `signInWithGoogle` leaves its promise open until something else settles it, mirroring §3.3: the deep-link
 *   listener commits the session and `signIn()` only waits. `settleGoogle` stands in for that listener.
 */

const LATENCY_MS = 450;

interface MockAccount {
  /** Plaintext, in memory, for a scaffold with no server to send it to. Never written anywhere. */
  password: string;
  confirmed: boolean;
}

export type GoogleOutcome = "signedIn" | "cancelled" | "failed";

function wait(): Promise<void> {
  return new Promise((done) => {
    setTimeout(done, LATENCY_MS);
  });
}

/** GoTrue lowercases an address before storing it, so `A@x.com` and `a@x.com` must be one account here too. */
function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

export interface MockHandle {
  adapter: CloudAdapter;
  /** True while a mock Google trip is waiting for its stand-in deep link. */
  googlePending(): boolean;
  settleGoogle(outcome: GoogleOutcome): void;
}

const GOOGLE_DEMO_USER: AuthUser = { email: "tai.khoan.demo@gmail.com", via: "google" };

export function createMockAdapter(options: { configured?: boolean } = {}): MockHandle {
  const configured = options.configured !== false;
  const accounts = new Map<string, MockAccount>();
  let pendingGoogle: ((outcome: GoogleOutcome) => void) | null = null;

  const adapter: CloudAdapter = {
    // A mock always signs out across a reload, so there is never a session to hand back.
    restore: () => ({ configured, user: null }),

    signInWithGoogle() {
      // A second trip abandons the first, the way §3.3 drops a code that arrives with nothing awaiting it.
      return new Promise<AuthUser>((done, fail) => {
        pendingGoogle = (outcome) => {
          pendingGoogle = null;
          if (outcome === "signedIn") {
            done(GOOGLE_DEMO_USER);
            return;
          }
          if (outcome === "cancelled") {
            fail(new AuthCancelled());
            return;
          }
          fail(new AuthError(NETWORK_LINE));
        };
      });
    },

    async signUp(email, password, requireEmailConfirmation): Promise<SignUpResult> {
      const address = normalizeEmail(email);
      // Stored before the answer, so repeating the address reaches the same branch instead of a different one.
      accounts.set(address, { password, confirmed: !requireEmailConfirmation });
      await wait();
      if (requireEmailConfirmation) return { outcome: "awaitingConfirmation", user: null };
      return { outcome: "signedIn", user: { email: address, via: "email" } };
    },

    async signInWithPassword(email, password): Promise<AuthUser> {
      const address = normalizeEmail(email);
      const account = accounts.get(address);
      await wait();
      if (!account || account.password !== password || !account.confirmed) {
        throw new AuthError(BAD_CREDENTIALS);
      }
      return { email: address, via: "email" };
    },

    /** Always resolves, whether or not the address exists — `RESET_SENT` words both cases the same way. */
    async sendPasswordReset() {
      await wait();
    },

    async signOut() {
      await wait();
    },
  };

  return {
    adapter,
    googlePending: () => pendingGoogle !== null,
    settleGoogle(outcome) {
      pendingGoogle?.(outcome);
    },
  };
}
