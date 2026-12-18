import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import type { ScheduleItem, ToastMessage } from "./types";
import { DAY_LABELS } from "./time";
import {
  createBlankItem,
  loadItems,
  nextSlotNumber,
  parseImport,
  saveItems,
  serializeItems,
} from "./store";
import type { NotificationStatus } from "./notifications";
import {
  ensurePermissions,
  openExactAlarmSettings,
  readStatus,
  setWebNotifier,
  syncNotifications,
  testNotification,
} from "./notifications";
import { FocusCard } from "./components/FocusCard";
import { DayTabs } from "./components/DayTabs";
import { ItemRow } from "./components/ItemRow";
import { ItemSheet } from "./components/ItemSheet";
import { SettingsPanel } from "./components/SettingsPanel";
import { ToastStack } from "./components/ToastStack";
import { PlusIcon, SlidersIcon } from "./components/icons";

const dateFormatter = new Intl.DateTimeFormat("vi-VN", {
  weekday: "long",
  day: "numeric",
  month: "long",
});

export default function App() {
  const [items, setItems] = useState<ScheduleItem[]>(() => loadItems());
  const [now, setNow] = useState(() => new Date());
  const [selectedDay, setSelectedDay] = useState(() => new Date().getDay());
  const [sheet, setSheet] = useState<{ item: ScheduleItem; isNew: boolean } | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [status, setStatus] = useState<NotificationStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  const pushToast = useCallback((title: string, body: string) => {
    const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    setToasts((prev) => [...prev.slice(-2), { id, title, body }]);
    window.setTimeout(() => setToasts((prev) => prev.filter((toast) => toast.id !== id)), 6000);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((toast) => toast.id !== id));
  }, []);

  useEffect(() => {
    setWebNotifier((title, body) => pushToast(title, body));
    return () => setWebNotifier(null);
  }, [pushToast]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    void ensurePermissions().then(setStatus);
  }, []);

  // Lưu + bấm lại báo thức mỗi lần lịch thay đổi (thêm / sửa / xóa / bật-tắt / import).
  useEffect(() => {
    saveItems(items);
    let ignored = false;
    void syncNotifications(items).then((hint) => {
      if (hint && !ignored) pushToast("Báo thức", hint);
    });
    return () => {
      ignored = true;
    };
  }, [items, pushToast]);

  const counts = useMemo(() => {
    const table = new Array<number>(7).fill(0);
    for (const item of items) {
      for (const day of item.daysOfWeek) table[day] += 1;
    }
    return table;
  }, [items]);

  const dayItems = useMemo(
    () =>
      items
        .filter((item) => item.daysOfWeek.includes(selectedDay))
        .sort((a, b) => a.startTime.localeCompare(b.startTime) || a.title.localeCompare(b.title)),
    [items, selectedDay],
  );

  const saveItem = (item: ScheduleItem) => {
    setItems((prev) =>
      prev.some((entry) => entry.id === item.id)
        ? prev.map((entry) => (entry.id === item.id ? item : entry))
        : [...prev, item],
    );
    setSheet(null);
    pushToast("Đã lưu", `"${item.title}" · ${item.startTime}–${item.endTime}`);
  };

  const deleteItem = (id: string) => {
    const removed = items.find((entry) => entry.id === id);
    setItems((prev) => prev.filter((entry) => entry.id !== id));
    setSheet(null);
    if (removed) pushToast("Đã xóa", `"${removed.title}" khỏi lịch.`);
  };

  const toggleItem = (id: string) => {
    setItems((prev) =>
      prev.map((entry) => (entry.id === id ? { ...entry, enabled: !entry.enabled } : entry)),
    );
  };

  const runWithFeedback = (action: () => Promise<string | null>) => {
    setBusy(true);
    void action()
      .then((message) => {
        if (message) pushToast("Báo thức", message);
      })
      .finally(() => setBusy(false));
  };

  const handleResync = () => {
    runWithFeedback(async () => {
      const hint = await syncNotifications(items);
      setStatus(await readStatus());
      return hint ?? `Đã bấm lại ${dayItems.length > 0 ? "báo thức" : "lịch báo thức (trống)"}.`;
    });
  };

  const handleTest = () => runWithFeedback(testNotification);

  const handleOpenExactAlarm = () => runWithFeedback(openExactAlarmSettings);

  const handleExport = () => {
    const json = serializeItems(items);
    const filename = `kronium-${new Date().toISOString().slice(0, 10)}.json`;
    let saved = false;
    try {
      const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 2000);
      saved = true;
    } catch {
      saved = false;
    }
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(json).then(
        () => pushToast("Đã xuất JSON", saved ? `File ${filename} + bản sao trong clipboard.` : "JSON đã vào clipboard."),
        () => pushToast("Đã xuất JSON", saved ? `Đã tải file ${filename}.` : "Trình duyệt chặn xuất file."),
      );
      return;
    }
    pushToast(
      "Đã xuất JSON",
      saved ? `Đã tải file ${filename}.` : "Trình duyệt chặn xuất file, hãy thử trên Android.",
    );
  };

  const handleImportFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const result = parseImport(await file.text());
    if (result.error) {
      pushToast("Import thất bại", result.error);
      return;
    }
    setItems(result.items);
    for (const warning of result.warnings) pushToast("Đã sửa khi import", warning);
    pushToast("Đã import", `${result.items.length} mục lịch vào bộ nhớ máy.`);
  };

  const today = now.getDay();

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="pt-safe sticky top-0 z-20 border-b border-line bg-ground/90 backdrop-blur">
        <div className="mx-auto flex w-full max-w-md items-center gap-3 px-4 py-3">
          <div className="min-w-0">
            <h1 className="text-lg font-semibold leading-none tracking-tight">Kronium</h1>
            <p className="mt-1.5 truncate text-xs text-muted first-letter:uppercase">
              {dateFormatter.format(now)} · {DAY_LABELS[today]}
            </p>
          </div>
          <button
            type="button"
            aria-label="Mở cài đặt"
            aria-expanded={showSettings}
            onClick={() => setShowSettings((open) => !open)}
            className={`ml-auto flex h-11 w-11 shrink-0 items-center justify-center rounded-full border transition-colors ${
              showSettings ? "border-accent bg-accent/15 text-accent" : "border-line text-muted"
            }`}
          >
            <SlidersIcon />
          </button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-md flex-1 space-y-4 px-4 pb-32 pt-4">
        <FocusCard items={items} now={now} />

        <DayTabs selected={selectedDay} today={today} counts={counts} onSelect={setSelectedDay} />

        <section className="space-y-2">
          <h2 className="pt-1 text-xs font-semibold uppercase tracking-wide text-muted">
            Lịch {DAY_LABELS[selectedDay]} · {dayItems.length} mục
          </h2>
          {dayItems.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-line p-5 text-center text-sm text-muted">
              Ngày này chưa có mục nào. Chạm <span className="text-accent">+</span> để thêm.
            </p>
          ) : (
            dayItems.map((item) => (
              <ItemRow
                key={item.id}
                item={item}
                onEdit={() => setSheet({ item, isNew: false })}
                onToggle={() => toggleItem(item.id)}
              />
            ))
          )}
        </section>

        {showSettings && (
          <SettingsPanel
            status={status}
            busy={busy}
            onTest={handleTest}
            onResync={handleResync}
            onExport={handleExport}
            onImport={() => fileRef.current?.click()}
            onOpenExactAlarm={handleOpenExactAlarm}
          />
        )}
      </main>

      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={(event) => void handleImportFile(event)}
      />

      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 mx-auto mb-safe flex w-full max-w-md justify-end px-4 pb-4">
        <button
          type="button"
          aria-label="Thêm mục lịch"
          onClick={() => setSheet({ item: createBlankItem(nextSlotNumber(items)), isNew: true })}
          className="pointer-events-auto flex h-14 w-14 items-center justify-center rounded-full bg-accent text-accent-ink shadow-lg active:scale-95"
        >
          <PlusIcon className="h-6 w-6" />
        </button>
      </div>

      {sheet && (
        <ItemSheet
          key={sheet.item.id}
          initial={sheet.item}
          isNew={sheet.isNew}
          onClose={() => setSheet(null)}
          onSave={saveItem}
          onDelete={() => deleteItem(sheet.item.id)}
        />
      )}

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
