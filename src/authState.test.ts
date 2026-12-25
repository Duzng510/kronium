import { describe, expect, it } from "vitest";
import { AuthCancelled, AuthError } from "./cloud.ts";
import type { AuthState } from "./authState.ts";
import {
  AWAITING_LINE,
  BAD_CREDENTIALS,
  CONFIRM_MISMATCH,
  EMAIL_INVALID,
  INITIAL_AUTH_STATE,
  MIN_PASSWORD,
  MOCK_BADGE,
  NETWORK_LINE,
  PASSWORD_TOO_LONG,
  PASSWORD_TOO_SHORT,
  RESET_SENT,
  describeAuthPhase,
  isValidEmail,
  passwordByteLength,
  reduceAuth,
  validateSignIn,
  validateSignUp,
} from "./authState.ts";
import { createMockAdapter } from "./authMock.ts";

const USER = { email: "dung@vnexpress.net", via: "email" } as const;

function step(state: AuthState, ...events: Parameters<typeof reduceAuth>[1][]): AuthState {
  return events.reduce((acc, event) => reduceAuth(acc, event), state);
}

describe("reduceAuth", () => {
  it("opens with no session and no message", () => {
    expect(INITIAL_AUTH_STATE).toEqual({ phase: "signedOut", user: null, error: null });
  });

  it("unconfigured absorbs every event except configure", () => {
    const stuck: AuthState = { phase: "unconfigured", user: null, error: null };
    const events: Parameters<typeof reduceAuth>[1][] = [
      { type: "begin" },
      { type: "signedIn", user: USER },
      { type: "failed", message: NETWORK_LINE },
      { type: "signedOut" },
      { type: "cancelled" },
    ];
    for (const event of events) expect(reduceAuth(stuck, event)).toBe(stuck);
    expect(reduceAuth(stuck, { type: "configure" })).toEqual(INITIAL_AUTH_STATE);
  });

  it("drops a second begin while a request is in flight", () => {
    const pending = reduceAuth(INITIAL_AUTH_STATE, { type: "begin" });
    expect(pending.phase).toBe("pending");
    expect(reduceAuth(pending, { type: "begin" })).toBe(pending);
  });

  it("keeps the session through a spinner", () => {
    const signedIn: AuthState = { phase: "signedIn", user: USER, error: null };
    expect(reduceAuth(signedIn, { type: "begin" })).toEqual({ phase: "pending", user: USER, error: null });
  });

  it("treats a cancel as a change of mind, not a failure", () => {
    const pending = step(INITIAL_AUTH_STATE, { type: "begin" });
    expect(reduceAuth(pending, { type: "cancelled" })).toEqual(INITIAL_AUTH_STATE);
  });

  it("unwinds a spinner on cancel without signing anyone out", () => {
    const pending = step({ phase: "signedIn", user: USER, error: null }, { type: "begin" });
    expect(reduceAuth(pending, { type: "cancelled" })).toEqual({ phase: "signedIn", user: USER, error: null });
  });

  it("leaves an account awaiting confirmation where it was", () => {
    const awaiting = step(INITIAL_AUTH_STATE, { type: "confirmationSent" });
    expect(reduceAuth(awaiting, { type: "cancelled" })).toEqual(awaiting);
  });

  it("keeps a session when the sign-out never reached the server", () => {
    const signedIn: AuthState = { phase: "signedIn", user: USER, error: null };
    const failed = step(signedIn, { type: "begin" }, { type: "failed", message: NETWORK_LINE });
    expect(failed).toEqual({ phase: "signedIn", user: USER, error: NETWORK_LINE });
  });

  it("clears the previous message on the next attempt", () => {
    const errored = step(INITIAL_AUTH_STATE, { type: "failed", message: BAD_CREDENTIALS });
    expect(errored.error).toBe(BAD_CREDENTIALS);
    expect(reduceAuth(errored, { type: "begin" }).error).toBeNull();
  });

  it("a notice stops the spinner and changes nobody", () => {
    const pending = step(INITIAL_AUTH_STATE, { type: "begin" });
    expect(reduceAuth(pending, { type: "notice" })).toEqual(INITIAL_AUTH_STATE);
  });

  it("sign-out forgets the user and the message together", () => {
    const dirty: AuthState = { phase: "signedIn", user: USER, error: NETWORK_LINE };
    expect(reduceAuth(dirty, { type: "signedOut" })).toEqual(INITIAL_AUTH_STATE);
  });
});

describe("the status line", () => {
  it("names each phase in Vietnamese", () => {
    expect(describeAuthPhase({ phase: "signedOut", user: null, error: null })).toBe(
      "Lịch của bạn chỉ nằm trên máy này.",
    );
    expect(describeAuthPhase({ phase: "unconfigured", user: null, error: null })).toBe(
      "Dịch vụ đám mây chưa được cấu hình trên bản cài này.",
    );
    expect(describeAuthPhase({ phase: "awaitingConfirmation", user: null, error: null })).toBe(AWAITING_LINE);
    expect(describeAuthPhase({ phase: "signedIn", user: USER, error: null })).toBe(USER.email);
    expect(describeAuthPhase({ phase: "pending", user: USER, error: null })).toBe(
      "Đang liên lạc với dịch vụ đám mây…",
    );
  });
});

describe("the field rules", () => {
  it("accepts the shapes a university mailbox actually uses", () => {
    for (const email of ["dung@vnexpress.net", "t.a@hcmut.edu.vn", "a+b@x.io"]) {
      expect(isValidEmail(email)).toBe(true);
    }
  });

  it("refuses what the transport would refuse anyway", () => {
    for (const email of ["", "dung", "@vnexpress.net", "dung@", "dung @x.com", "dung@x", "dung@x.", "a@b@c.com"]) {
      expect(isValidEmail(email)).toBe(false);
    }
  });

  it("sign-up measures the password, sign-in deliberately does not", () => {
    const short = "a".repeat(MIN_PASSWORD - 1);
    expect(validateSignUp("dung@x.com", short, short)).toEqual({ password: PASSWORD_TOO_SHORT });
    expect(validateSignIn("dung@x.com")).toEqual({});
    expect(validateSignIn("not-an-email")).toEqual({ email: EMAIL_INVALID });
  });

  it("names a mismatch without echoing either password", () => {
    const errors = validateSignUp("dung@x.com", "secret1", "secret2");
    expect(errors).toEqual({ confirm: CONFIRM_MISMATCH });
    expect(JSON.stringify(errors)).not.toContain("secret");
  });

  it("counts the length ceiling in bytes, the way bcrypt does", () => {
    // 36 Vietnamese characters is 108 UTF-8 bytes: legal by character count, truncated by the server.
    const multibyte = "ẩ".repeat(36);
    expect(multibyte.length).toBeLessThan(72);
    expect(passwordByteLength(multibyte)).toBe(108);
    expect(validateSignUp("dung@x.com", multibyte, multibyte)).toEqual({ password: PASSWORD_TOO_LONG });
  });
});

describe("the mock adapter", () => {
  it("hands back no session at cold start", () => {
    expect(createMockAdapter().adapter.restore()).toEqual({ configured: true, user: null });
    expect(createMockAdapter({ configured: false }).adapter.restore().configured).toBe(false);
  });

  it("waits for an email confirmation before the account can sign in", async () => {
    const { adapter } = createMockAdapter();
    expect(await adapter.signUp(USER.email, "secret1", true)).toEqual({ outcome: "awaitingConfirmation", user: null });
    await expect(adapter.signInWithPassword(USER.email, "secret1")).rejects.toThrow(BAD_CREDENTIALS);
  });

  it("signs straight in when confirmation is off", async () => {
    const { adapter } = createMockAdapter();
    expect(await adapter.signUp(USER.email, "secret1", false)).toEqual({
      outcome: "signedIn",
      user: { email: USER.email, via: "email" },
    });
    expect((await adapter.signInWithPassword(USER.email, "secret1")).email).toBe(USER.email);
  });

  it("answers a taken address the same way as a free one", async () => {
    const { adapter } = createMockAdapter();
    const first = await adapter.signUp(USER.email, "secret1", false);
    const again = await adapter.signUp(USER.email, "totally-different", false);
    expect(again).toEqual(first);
    // The later write wins, so the duplicate never leaked which password was stored.
    await expect(adapter.signInWithPassword(USER.email, "secret1")).rejects.toThrow(BAD_CREDENTIALS);
  });

  it("collapses unknown, wrong and unconfirmed into one sentence", async () => {
    const { adapter } = createMockAdapter();
    await adapter.signUp(USER.email, "secret1", true);
    const unknown = adapter.signInWithPassword("never@registered.net", "secret1");
    const wrong = adapter.signInWithPassword(USER.email, "secret2");
    const unconfirmed = adapter.signInWithPassword(USER.email, "secret1");
    for (const attempt of [unknown, wrong, unconfirmed]) {
      await expect(attempt).rejects.toBeInstanceOf(AuthError);
      await expect(attempt).rejects.toThrow(BAD_CREDENTIALS);
    }
  });

  it("treats case as the same account, the way GoTrue does", async () => {
    const { adapter } = createMockAdapter();
    await adapter.signUp("DUNG@X.com", "secret1", false);
    expect((await adapter.signInWithPassword("dung@x.com", "secret1")).email).toBe("dung@x.com");
  });

  it("says the same thing whether or not the reset address exists", async () => {
    const { adapter } = createMockAdapter();
    await expect(adapter.sendPasswordReset("who@ever.net")).resolves.toBeUndefined();
    expect(RESET_SENT).toBe("Nếu tài khoản tồn tại, chúng tôi đã gửi liên kết đặt lại.");
  });

  it("leaves the Google trip open until something settles it", async () => {
    const { adapter, googlePending, settleGoogle } = createMockAdapter();
    const trip = adapter.signInWithGoogle();
    expect(googlePending()).toBe(true);
    settleGoogle("signedIn");
    expect(await trip).toEqual({ email: "tai.khoan.demo@gmail.com", via: "google" });
    expect(googlePending()).toBe(false);
  });

  it("rejects a cancelled Google trip with the non-failure error", async () => {
    const { adapter, settleGoogle } = createMockAdapter();
    const trip = adapter.signInWithGoogle();
    settleGoogle("cancelled");
    await expect(trip).rejects.toBeInstanceOf(AuthCancelled);
  });

  it("rejects a failed Google trip with the network sentence", async () => {
    const { adapter, settleGoogle } = createMockAdapter();
    const trip = adapter.signInWithGoogle();
    settleGoogle("failed");
    await expect(trip).rejects.toThrow(NETWORK_LINE);
  });

  it("forgets everything across a reload, which is why the badge exists", () => {
    expect(MOCK_BADGE).toContain("MÔ PHỎNG");
    expect(createMockAdapter().adapter.restore().user).toBeNull();
  });
});
