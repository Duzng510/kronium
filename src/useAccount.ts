import { useCallback, useState } from "react";
import { AuthCancelled, AuthError } from "./cloud.ts";
import type { CloudAdapter } from "./cloud.ts";
import type { AuthState } from "./authState.ts";
import {
  AWAITING_LINE,
  INITIAL_AUTH_STATE,
  NETWORK_LINE,
  RESET_SENT,
  describeAuthPhase,
  reduceAuth,
} from "./authState.ts";

export type AuthActionKind = "google" | "signUp" | "signIn" | "reset" | "signOut";

export type Notify = (title: string, body: string) => void;

export interface Account {
  state: AuthState;
  /** Which button is currently disabled and what it says while it waits (I5). */
  pendingAction: AuthActionKind | null;
  line: string;
  startGoogle(): void;
  /** The confirm field is validated in the sheet, not here: it never reaches an adapter. */
  signUp(email: string, password: string, requireEmailConfirmation: boolean): void;
  signIn(email: string, password: string): void;
  sendReset(email: string): void;
  signOut(): void;
  /** Leaving the sheet: unwinds a spinner and a message, changes nobody's sign-in state. */
  close(): void;
}

/**
 * An SDK rejection is never rendered. Only `AuthError`, whose message the adapter chose, reaches the screen;
 * anything else — `"Failed to fetch"`, a TypeError from a half-loaded client — collapses to `NETWORK_LINE`, which
 * is the sentence that is true whatever went wrong and says the schedule is untouched.
 */
function messageOf(error: unknown): string {
  return error instanceof AuthError ? error.message : NETWORK_LINE;
}

/**
 * Every cloud verb the account UI can start. Kept out of `App.tsx`, which is already 553 lines and holds the
 * schedule, notes, pomodoro and toast wiring; five more handlers would be the file doing a sixth thing.
 */
export function useAccount(adapter: CloudAdapter, notify: Notify): Account {
  const [state, setState] = useState<AuthState>(() => {
    const restored = adapter.restore();
    if (!restored.configured) return { phase: "unconfigured", user: null, error: null };
    return restored.user
      ? { phase: "signedIn", user: restored.user, error: null }
      : INITIAL_AUTH_STATE;
  });
  const [pendingAction, setPendingAction] = useState<AuthActionKind | null>(null);

  const finish = useCallback(
    (event: Parameters<typeof reduceAuth>[1], message?: [string, string]) => {
      setState((prev) => reduceAuth(prev, event));
      setPendingAction(null);
      if (message) notify(message[0], message[1]);
    },
    [notify],
  );

  const start = useCallback(
    <T,>(kind: AuthActionKind, call: () => Promise<T>, onOk: (value: T) => void) => {
      setState((prev) => reduceAuth(prev, { type: "begin" }));
      setPendingAction(kind);
      void call().then(
        onOk,
        (error: unknown) => {
          // Closing the Google tab is the person changing their mind: back to signed out, no red anything.
          if (error instanceof AuthCancelled) {
            finish({ type: "cancelled" });
            return;
          }
          finish({ type: "failed", message: messageOf(error) });
        },
      );
    },
    [finish],
  );

  const startGoogle = useCallback(() => {
    start("google", () => adapter.signInWithGoogle(), (user) => {
      finish({ type: "signedIn", user }, ["Đã đăng nhập", user.email]);
    });
  }, [adapter, finish, start]);

  const signUp = useCallback(
    (email: string, password: string, requireEmailConfirmation: boolean) => {
      start("signUp", () => adapter.signUp(email, password, requireEmailConfirmation), (result) => {
        if (result.outcome === "awaitingConfirmation") {
          finish({ type: "confirmationSent" }, ["Đã gửi email xác nhận", AWAITING_LINE]);
          return;
        }
        finish({ type: "signedIn", user: result.user }, ["Đã đăng ký", result.user.email]);
      });
    },
    [adapter, finish, start],
  );

  const signIn = useCallback(
    (email: string, password: string) => {
      start("signIn", () => adapter.signInWithPassword(email, password), (user) => {
        finish({ type: "signedIn", user }, ["Đã đăng nhập", user.email]);
      });
    },
    [adapter, finish, start],
  );

  const sendReset = useCallback(
    (email: string) => {
      start("reset", () => adapter.sendPasswordReset(email), () => {
        // A link was posted; nobody signed in or out. `notice` drops the spinner and leaves the phase alone.
        finish({ type: "notice" }, ["Đã gửi liên kết đặt lại", RESET_SENT]);
      });
    },
    [adapter, finish, start],
  );

  const signOut = useCallback(() => {
    start("signOut", () => adapter.signOut(), () => {
      finish({ type: "signedOut" }, ["Đã đăng xuất", "Lịch trên máy vẫn nguyên."]);
    });
  }, [adapter, finish, start]);

  const close = useCallback(() => finish({ type: "cancelled" }), [finish]);

  return {
    state,
    pendingAction,
    line: describeAuthPhase(state),
    startGoogle,
    signUp,
    signIn,
    sendReset,
    signOut,
    close,
  };
}
