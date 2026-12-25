import type { AuthPhase, AuthUser } from "./cloud.ts";

/**
 * The auth state machine and its copy, with no React and no DOM in sight. That is the repo's existing split —
 * `isValidTime` and `endsAfterStart` live in `src/time.ts` and the sheet only renders them — and it is what lets
 * `tools/cloud-laws.mjs` load this file in plain Node.
 *
 * Every user-visible sentence is declared once, here, so law K-I can hold the components to it and a reworded
 * string cannot drift out unnoticed.
 */

/** RFC 5321 caps an address path at 254 characters; a longer input can never be delivered. */
export const MAX_EMAIL = 254;

/**
 * Proposed, not measured. 6 is Supabase's own project default, so the client and the server agree without a
 * second decision; the owner may raise it, but then the Dashboard setting has to move with it (T013).
 */
export const MIN_PASSWORD = 6;

/** bcrypt — what GoTrue hashes with — silently truncates past 72 bytes, so a longer input authenticates a
 *  shorter one. Rejecting at 72 is the server's limit expressed early, not a taste choice. */
export const MAX_PASSWORD = 72;

/**
 * The truncation ceiling is counted in UTF-8 bytes, not characters, so a 40-character Vietnamese password can be
 * over it. Measuring characters here would let exactly the input this constant exists to catch through.
 */
export function passwordByteLength(value: string): number {
  return new TextEncoder().encode(value).length;
}

export const EMAIL_INVALID = "Nhập địa chỉ email hợp lệ.";
export const PASSWORD_TOO_SHORT = `Mật khẩu phải có ít nhất ${MIN_PASSWORD} ký tự.`;
export const PASSWORD_TOO_LONG = `Mật khẩu tối đa ${MAX_PASSWORD} ký tự.`;
export const CONFIRM_MISMATCH = "Mật khẩu nhập lại không khớp.";
export const SIGNED_OUT_LINE = "Lịch của bạn chỉ nằm trên máy này.";
export const UNCONFIGURED_LINE = "Dịch vụ đám mây chưa được cấu hình trên bản cài này.";
export const AWAITING_LINE = "Kiểm tra hộp thư để xác nhận email.";
export const MOCK_BADGE = "MÔ PHỎNG — chưa có máy chủ. Không có dữ liệu nào rời máy.";
export const NETWORK_LINE = "Không gọi được dịch vụ đám mây. Lịch trên máy vẫn nguyên.";

/**
 * One sentence for a wrong password and for an address that has no account. Two different sentences would turn
 * the sign-in form into a tool for listing which emails are registered. Law K-H keeps it one.
 */
export const BAD_CREDENTIALS = "Email hoặc mật khẩu không đúng.";

/** Same reasoning: the reset form answers identically whether or not the account exists. */
export const RESET_SENT = "Nếu tài khoản tồn tại, chúng tôi đã gửi liên kết đặt lại.";

/**
 * Deliberately permissive: a client regex that is stricter than the server rejects real addresses, and this
 * screen has no authority to decide deliverability. It asks only the questions the transport will ask anyway —
 * one `@`, something on each side, a dotted domain, no spaces, under the length ceiling.
 */
export function isValidEmail(value: string): boolean {
  const email = value.trim();
  if (email === "" || email.length > MAX_EMAIL) return false;
  if (/\s/.test(email)) return false;
  const parts = email.split("@");
  if (parts.length !== 2) return false;
  const [local, domain] = parts;
  if (local === "" || domain === "") return false;
  if (domain.startsWith(".") || domain.endsWith(".")) return false;
  return domain.includes(".");
}

export interface FieldErrors {
  email?: string;
  password?: string;
  confirm?: string;
}

/**
 * Sign-up validates the password length because the client is the cheap place to say "too short" before a
 * round trip. Sign-in deliberately does not: an account created under a different policy on another device must
 * stay signable-in, so the server decides that one and a short input simply gets `BAD_CREDENTIALS`.
 */
export function validateSignUp(email: string, password: string, confirm: string): FieldErrors {
  const errors: FieldErrors = {};
  if (!isValidEmail(email)) errors.email = EMAIL_INVALID;
  if (password.length < MIN_PASSWORD) errors.password = PASSWORD_TOO_SHORT;
  else if (passwordByteLength(password) > MAX_PASSWORD) errors.password = PASSWORD_TOO_LONG;
  if (password !== confirm) errors.confirm = CONFIRM_MISMATCH;
  return errors;
}

export function validateSignIn(email: string): FieldErrors {
  return isValidEmail(email) ? {} : { email: EMAIL_INVALID };
}

export interface AuthState {
  phase: AuthPhase;
  user: AuthUser | null;
  /** The one sentence allowed on screen, or null. Never two variants of the same failure. */
  error: string | null;
}

export type AuthEvent =
  | { type: "begin" }
  | { type: "signedIn"; user: AuthUser }
  | { type: "confirmationSent" }
  /** A request that told the person something without changing who they are — a reset link, chiefly. */
  | { type: "notice" }
  | { type: "cancelled" }
  | { type: "failed"; message: string }
  | { type: "signedOut" }
  | { type: "configure" };

export const INITIAL_AUTH_STATE: AuthState = { phase: "signedOut", user: null, error: null };

/**
 * A reducer rather than a call in each handler, because three separate entry points — the Google button, the two
 * forms, the deep-link listener that §3.3 says commits the session on its own — would otherwise each decide
 * independently what `pending` means.
 */
export function reduceAuth(state: AuthState, event: AuthEvent): AuthState {
  // Nothing may happen before an adapter exists. This branch is why `unconfigured` is a phase and not a boolean.
  if (state.phase === "unconfigured") {
    return event.type === "configure" ? { ...INITIAL_AUTH_STATE } : state;
  }

  switch (event.type) {
    case "begin":
      // Re-entry while a request is in flight is dropped here, not only disabled in the DOM.
      return state.phase === "pending" ? state : { phase: "pending", user: state.user, error: null };
    case "signedIn":
      return { phase: "signedIn", user: event.user, error: null };
    case "confirmationSent":
      return { phase: "awaitingConfirmation", user: null, error: null };
    case "notice":
      // A reset link leaves the sign-in state exactly where it found it. Only the spinner stops.
      return { ...state, phase: state.user ? "signedIn" : "signedOut", error: null };
    case "cancelled": {
      // §3.6: closing the Google tab — or the sheet — is the person changing their mind, not a failure, so it
      // records no message. It only unwinds a spinner; a session or an account awaiting email stays put.
      const phase: AuthPhase = state.phase === "pending" ? (state.user ? "signedIn" : "signedOut") : state.phase;
      return { phase, user: state.user, error: null };
    }
    case "failed":
      // The sentence changes, the identity does not: a sign-out that never reached the server must not have
      // locally logged the person out of an account they still hold a session for.
      return { ...state, phase: state.user ? "signedIn" : "signedOut", user: state.user, error: event.message };
    case "signedOut":
      return { ...INITIAL_AUTH_STATE };
    case "configure":
      return state;
  }
}

/** The status line under the **Tài khoản** heading. */
export function describeAuthPhase(state: AuthState): string {
  switch (state.phase) {
    case "unconfigured":
      return UNCONFIGURED_LINE;
    case "signedOut":
      return SIGNED_OUT_LINE;
    case "pending":
      return "Đang liên lạc với dịch vụ đám mây…";
    case "awaitingConfirmation":
      return AWAITING_LINE;
    case "signedIn":
      return state.user ? state.user.email : SIGNED_OUT_LINE;
  }
}
