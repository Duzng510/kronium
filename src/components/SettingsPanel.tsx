import type { NotificationStatus } from "../notifications";
import type { ThemePreference } from "../appearance";
import type { Account } from "../useAccount";
import { isNative } from "../notifications";
import { AccountSection } from "./AccountSection";
import { BellIcon, ExportIcon, ImportIcon, PlusIcon, RefreshIcon } from "./icons";

interface Props {
  status: NotificationStatus | null;
  busy: boolean;
  theme: ThemePreference;
  account: Account;
  isMock: boolean;
  onThemeChange: (preference: ThemePreference) => void;
  onTest: () => void;
  onResync: () => void;
  onExport: () => void;
  onImport: () => void;
  onOpenTemplates: () => void;
  onOpenAuth: () => void;
  onOpenExactAlarm: () => void;
}

const actionClass =
  "flex min-h-11 items-center gap-2 rounded-2xl border border-line bg-raised px-4 text-sm font-medium active:border-accent";

const THEME_OPTIONS: readonly { value: ThemePreference; label: string }[] = [
  { value: "auto", label: "Tự động" },
  { value: "light", label: "Sáng" },
  { value: "dark", label: "Tối" },
];

function StateDot({ value }: { value: string }) {
  const granted = value === "granted";
  return (
    <span className={`h-2 w-2 rounded-full ${granted ? "bg-success" : "bg-danger"}`} />
  );
}

export function SettingsPanel({
  status,
  busy,
  theme,
  account,
  isMock,
  onThemeChange,
  onTest,
  onResync,
  onExport,
  onImport,
  onOpenTemplates,
  onOpenAuth,
  onOpenExactAlarm,
}: Props) {
  const exactDenied = status?.exactAlarm === "denied";

  return (
    <section className="space-y-4 rounded-3xl border border-line bg-surface p-5">
      <header>
        <h3 className="text-sm font-semibold uppercase tracking-wide text-muted">
          Cài đặt / Báo thức
        </h3>
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          {!isNative ? (
            <span className="text-muted">Đang chạy chế độ web preview — thông báo chỉ mô phỏng.</span>
          ) : (
            <>
              <span className="flex items-center gap-2">
                <StateDot value={status?.display ?? "prompt"} />
                Thông báo: {status?.display === "granted" ? "đã cấp" : "chưa cấp"}
              </span>
              {status?.exactAlarm && (
                <span className="flex items-center gap-2">
                  <StateDot value={status.exactAlarm} />
                  Báo thức chính xác: {status.exactAlarm === "granted" ? "đã cấp" : "chưa cấp"}
                </span>
              )}
            </>
          )}
        </div>
        {status?.hint && <p className="mt-2 text-xs text-accent">{status.hint}</p>}
      </header>

      <div className="space-y-2">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-muted">Giao diện</h4>
        <div className="grid grid-cols-3 gap-2" role="group" aria-label="Chế độ giao diện">
          {THEME_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={theme === option.value}
              onClick={() => onThemeChange(option.value)}
              className={`flex min-h-11 items-center justify-center rounded-2xl border px-2 text-sm font-medium transition-colors ${
                theme === option.value
                  ? "border-accent bg-accent/15 text-accent"
                  : "border-line bg-raised text-muted active:border-accent"
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      <AccountSection account={account} isMock={isMock} onOpenAuth={onOpenAuth} />

      <div className="space-y-2">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-muted">Thời gian biểu mẫu</h4>
        <button type="button" onClick={onOpenTemplates} className={actionClass}>
          <PlusIcon className="h-4 w-4" /> Chọn lịch mẫu
        </button>
        <p className="text-xs leading-relaxed text-muted">
          Mẫu Sinh viên và Người đi làm được thêm vào lịch đang có, không xóa mục cũ.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-2">
        <button type="button" onClick={onTest} disabled={busy} className={actionClass}>
          <BellIcon className="h-4 w-4" /> Test thông báo sau 5 giây
        </button>
        <button type="button" onClick={onResync} disabled={busy} className={actionClass}>
          <RefreshIcon className="h-4 w-4" /> {busy ? "Đang đồng bộ…" : "Đồng bộ lại báo thức"}
        </button>
        {isNative && exactDenied && (
          <button type="button" onClick={onOpenExactAlarm} className={actionClass}>
            <BellIcon className="h-4 w-4" /> Mở cài đặt báo thức chính xác
          </button>
        )}
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={onExport} className={actionClass}>
            <ExportIcon className="h-4 w-4" /> Export JSON
          </button>
          <button type="button" onClick={onImport} className={actionClass}>
            <ImportIcon className="h-4 w-4" /> Import JSON
          </button>
        </div>
      </div>

      <p className="rounded-2xl border border-line bg-ground/60 p-4 text-xs leading-relaxed text-muted">
        Trên điện thoại, sau khi cài hãy vào <strong className="text-ink">Thông tin ứng dụng → Pin → Không hạn
        chế</strong>, và cấp quyền <strong className="text-ink">báo thức chính xác</strong> nếu máy hỏi. Nếu bỏ
        qua, Android sẽ hoãn thông báo khi Kronium chạy nền hoặc khi máy đang ngủ.
      </p>
    </section>
  );
}
