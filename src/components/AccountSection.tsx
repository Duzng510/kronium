import type { Account } from "../useAccount";
import { MOCK_BADGE } from "../authState";
import { ExitIcon, UserIcon } from "./icons";

interface Props {
  account: Account;
  /** Drives the badge and nothing else: the account UI must not branch on which adapter it was handed. */
  isMock: boolean;
  onOpenAuth: () => void;
}

const actionClass =
  "flex min-h-11 items-center gap-2 rounded-2xl border border-line bg-raised px-4 text-sm font-medium active:border-accent";

export function AccountSection({ account, isMock, onOpenAuth }: Props) {
  const { phase } = account.state;
  const busy = account.pendingAction !== null;
  const signedIn = phase === "signedIn";

  return (
    <div className="space-y-2">
      <h4 className="text-xs font-semibold uppercase tracking-wide text-muted">Tài khoản</h4>
      <p className={`text-sm ${account.state.error ? "text-danger" : "text-muted"}`}>
        {account.state.error ?? account.line}
      </p>
      {isMock && <p className="text-[11px] leading-relaxed text-muted">{MOCK_BADGE}</p>}

      {signedIn ? (
        <button
          type="button"
          onClick={account.signOut}
          disabled={busy}
          className={`${actionClass} w-full disabled:opacity-40`}
        >
          <ExitIcon className="h-4 w-4" /> Đăng xuất
        </button>
      ) : (
        <button
          type="button"
          onClick={onOpenAuth}
          disabled={busy || phase === "unconfigured"}
          className={`${actionClass} w-full disabled:opacity-40`}
        >
          <UserIcon className="h-4 w-4" /> Đăng nhập hoặc đăng ký
        </button>
      )}
    </div>
  );
}
