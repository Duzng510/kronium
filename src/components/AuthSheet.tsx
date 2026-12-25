import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import type { Account } from "../useAccount";
import type { GoogleOutcome, MockHandle } from "../authMock";
import type { FieldErrors } from "../authState";
import {
  AWAITING_LINE,
  MAX_EMAIL,
  MAX_PASSWORD,
  MOCK_BADGE,
  validateSignIn,
  validateSignUp,
} from "../authState";
import { CloseIcon } from "./icons";

interface Props {
  account: Account;
  onClose: () => void;
  /**
   * Only the mock can answer a Google trip that has no browser behind it, so the settle control lives here and
   * nowhere else. T013 deletes this prop together with `src/authMock.ts`; nothing else in the sheet knows.
   */
  mock: Pick<MockHandle, "settleGoogle"> | null;
}

type Mode = "signIn" | "signUp" | "reset";

const MODES: readonly { value: Mode; label: string; submit: string }[] = [
  { value: "signIn", label: "Đăng nhập", submit: "Đăng nhập" },
  { value: "signUp", label: "Đăng ký", submit: "Tạo tài khoản" },
  { value: "reset", label: "Quên mật khẩu", submit: "Gửi liên kết" },
];

const SETTLE: readonly { value: GoogleOutcome; label: string }[] = [
  { value: "signedIn", label: "Thành công" },
  { value: "cancelled", label: "Người dùng huỷ" },
  { value: "failed", label: "Không gọi được" },
];

const inputClass =
  "min-h-11 w-full rounded-2xl border border-line bg-raised px-4 text-[15px] text-ink outline-none focus:border-accent";

function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <div>
      <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-muted">{label}</p>
      {children}
      {hint && <p className="mt-1.5 text-xs text-danger">{hint}</p>}
    </div>
  );
}

export function AuthSheet({ account, onClose, mock }: Props) {
  const [mode, setMode] = useState<Mode>("signIn");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [requireConfirmation, setRequireConfirmation] = useState(true);
  const [touched, setTouched] = useState(false);

  const { state, pendingAction } = account;
  const busy = pendingAction !== null;
  const modeSpec = MODES.find((entry) => entry.value === mode) ?? MODES[0];

  useEffect(() => {
    if (state.phase === "signedIn") onClose();
  }, [state.phase, onClose]);

  const errors: FieldErrors = !touched
    ? {}
    : mode === "signUp"
      ? validateSignUp(email, password, confirm)
      : validateSignIn(email);

  const canSubmit =
    !busy && email.trim() !== "" && (mode === "reset" || password !== "");

  const submit = () => {
    const live = mode === "signUp" ? validateSignUp(email, password, confirm) : validateSignIn(email);
    setTouched(true);
    if (Object.keys(live).length > 0) return;
    const address = email.trim();
    if (mode === "reset") account.sendReset(address);
    else if (mode === "signUp") account.signUp(address, password, requireConfirmation);
    else account.signIn(address, password);
  };

  const startGoogle = () => {
    setTouched(true);
    account.startGoogle();
  };

  return (
    <div className="fixed inset-0 z-40 flex flex-col justify-end">
      <button
        type="button"
        aria-label="Đóng form tài khoản"
        onClick={onClose}
        className="animate-fade-in absolute inset-0 bg-scrim"
      />

      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
        className="animate-sheet-in relative mx-auto flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl border-t border-line bg-surface"
      >
        <header className="relative flex shrink-0 items-center gap-3 border-b border-line px-5 pb-4 pt-5">
          <span aria-hidden="true" className="absolute left-1/2 top-2 h-1 w-10 -translate-x-1/2 rounded-full bg-line" />
          <h2 className="text-base font-semibold">Tài khoản</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="ml-auto flex h-11 w-11 items-center justify-center rounded-full text-muted active:bg-raised"
          >
            <CloseIcon />
          </button>
        </header>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
          {mock !== null && (
            <p className="rounded-2xl border border-line bg-ground/60 p-3 text-xs leading-relaxed text-muted">
              {MOCK_BADGE}
            </p>
          )}

          {state.error && (
            <p role="alert" className="rounded-2xl border border-danger/40 bg-danger/10 p-3 text-sm text-danger">
              {state.error}
            </p>
          )}

          {state.phase === "awaitingConfirmation" && (
            <p className="rounded-2xl border border-accent/40 bg-accent/10 p-3 text-sm text-accent">
              {AWAITING_LINE}
            </p>
          )}

          <div role="group" aria-label="Chọn thao tác tài khoản" className="grid grid-cols-3 gap-2">
            {MODES.map((entry) => (
              <button
                key={entry.value}
                type="button"
                aria-pressed={mode === entry.value}
                disabled={busy}
                onClick={() => setMode(entry.value)}
                className={`min-h-11 rounded-2xl border px-2 text-sm font-medium transition-colors disabled:opacity-40 ${
                  mode === entry.value
                    ? "border-accent bg-accent/15 text-accent"
                    : "border-line bg-raised text-muted active:border-accent"
                }`}
              >
                {entry.label}
              </button>
            ))}
          </div>

          <Field label="Email" hint={errors.email}>
            <input
              className={inputClass}
              type="email"
              inputMode="email"
              autoComplete="email"
              aria-label="Địa chỉ email"
              value={email}
              disabled={busy}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="ten@truong.edu.vn"
              maxLength={MAX_EMAIL}
            />
          </Field>

          {mode !== "reset" && (
            <Field label="Mật khẩu" hint={errors.password}>
              <input
                className={inputClass}
                type="password"
                autoComplete={mode === "signUp" ? "new-password" : "current-password"}
                aria-label="Mật khẩu"
                value={password}
                disabled={busy}
                onChange={(event) => setPassword(event.target.value)}
                maxLength={MAX_PASSWORD}
              />
            </Field>
          )}

          {mode === "signUp" && (
            <Field label="Nhập lại mật khẩu" hint={errors.confirm}>
              <input
                className={inputClass}
                type="password"
                autoComplete="new-password"
                aria-label="Nhập lại mật khẩu"
                value={confirm}
                disabled={busy}
                onChange={(event) => setConfirm(event.target.value)}
                maxLength={MAX_PASSWORD}
              />
            </Field>
          )}

          {mode === "signUp" && (
            <button
              type="button"
              role="switch"
              aria-checked={requireConfirmation}
              disabled={busy}
              onClick={() => setRequireConfirmation((prev) => !prev)}
              className="flex min-h-11 w-full items-center gap-3 rounded-2xl border border-line bg-raised px-4 text-left text-sm active:border-accent disabled:opacity-40"
            >
              <span
                aria-hidden="true"
                className={`h-2.5 w-2.5 shrink-0 rounded-full ${requireConfirmation ? "bg-success" : "bg-line"}`}
              />
              <span className="text-muted">
                {requireConfirmation
                  ? "Cần xác nhận email trước khi đăng nhập"
                  : "Vào thẳng tài khoản, không xác nhận email"}
              </span>
            </button>
          )}

          {mode === "reset" && (
            <p className="text-xs leading-relaxed text-muted">
              Liên kết đặt lại gửi tới email này nếu tài khoản có tồn tại. Màn hình trả lời như nhau cho cả hai
              trường hợp.
            </p>
          )}

          <div className="space-y-2">
            <button
              type="button"
              onClick={startGoogle}
              disabled={busy}
              className="flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl border border-line bg-raised text-sm font-medium active:border-accent disabled:opacity-40"
            >
              <span aria-hidden="true" className="flex h-5 w-5 items-center justify-center rounded-full bg-ink text-[11px] font-bold text-ground">
                G
              </span>
              Tiếp tục với Google
            </button>

            {mock !== null && pendingAction === "google" && (
              <div
                role="group"
                aria-label="Chọn kết quả Google thay cho trình duyệt"
                className="space-y-2 rounded-2xl border border-line bg-ground/60 p-3"
              >
                <p className="text-xs text-muted">
                  Chưa có máy chủ, nên không có trình duyệt nào quay lại. Chọn một kết quả:
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {SETTLE.map((entry) => (
                    <button
                      key={entry.value}
                      type="button"
                      onClick={() => mock.settleGoogle(entry.value)}
                      className="min-h-11 rounded-xl border border-line bg-raised px-1 text-xs font-medium text-muted active:border-accent"
                    >
                      {entry.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        <footer className="pb-safe flex shrink-0 gap-3 border-t border-line px-5 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 flex-1 rounded-2xl border border-line text-sm font-medium text-muted active:bg-raised"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={!canSubmit}
            className="min-h-11 flex-1 rounded-2xl bg-accent text-sm font-semibold text-accent-ink disabled:opacity-40"
          >
            {busy && pendingAction !== "google" ? "Đang gửi…" : modeSpec.submit}
          </button>
        </footer>
      </form>
    </div>
  );
}
