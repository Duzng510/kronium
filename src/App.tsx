import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import type { Note, PomodoroRecord, ScheduleItem, ToastMessage } from "./types";
import { DAY_LABELS, formatClock } from "./time";
import { existingGroups } from "./theme";
import type { ThemePreference } from "./appearance";
import { loadThemePreference, resolveTheme, saveThemePreference } from "./appearance";
import {
  LEGACY_STORAGE_KEY,
  STORAGE_KEY,
  appendItems,
  autoSaveAllowed,
  createBlankItem,
  loadItems,
  nextSlotNumber,
  parseImport,
  saveItems,
  serializeState,
} from "./store";
import type { TemplateId } from "./templates";
import { templateById } from "./templates";
import { createNote, editNote, loadNotes, saveNotes, sortNotes, togglePin } from "./notes";
import { TOAST_LIFETIME_MS, owedMs, resumeDeadline } from "./toastDrag";
import type { NotificationStatus } from "./notifications";
import {
  cancelFocusAlert,
  ensurePermissions,
  openExactAlarmSettings,
  readStatus,
  scheduleFocusAlert,
  setWebNotifier,
  syncNotifications,
  testNotification,
} from "./notifications";
import {
  abandonSession,
  clampPreset,
  clockText,
  completeNow,
  loadRecord,
  pauseSession,
  remainingMs,
  resumeSession,
  rollForward,
  saveRecord,
  startWork,
} from "./pomodoro";
import { NowCard } from "./components/NowCard";
import { DayTabs } from "./components/DayTabs";
import { GroupChips } from "./components/GroupChips";
import { ItemRow } from "./components/ItemRow";
import { ItemSheet } from "./components/ItemSheet";
import { SettingsPanel } from "./components/SettingsPanel";
import { TemplateSheet } from "./components/TemplateSheet";
import { NotesPanel } from "./components/NotesPanel";
import { PomodoroPanel } from "./components/PomodoroPanel";
import { MAX_VISIBLE_TOASTS, ToastStack } from "./components/ToastStack";
import { PlusIcon, NotesIcon, SlidersIcon, TimerIcon } from "./components/icons";

/**
 * How many lines of a grouped warning stay on the card. Past this the count takes over, because a
 * fourth line pushes the card into the header of the screen it is meant to inform.
 */
const GROUP_VISIBLE_LINES = 3;

const dateFormatter = new Intl.DateTimeFormat("vi-VN", {
  day: "numeric",
  month: "numeric",
});

function greetingFor(hour: number): string {
  if (hour < 11) return "Chào buổi sáng";
  if (hour < 14) return "Chào buổi trưa";
  if (hour < 18) return "Chào buổi chiều";
  return "Chào buổi tối";
}

export default function App() {
  const [boot, setBoot] = useState(() => loadItems());
  const [items, setItems] = useState<ScheduleItem[]>(boot.items);
  const [now, setNow] = useState(() => new Date());
  const [selectedDay, setSelectedDay] = useState(() => new Date().getDay());
  const [groupFilter, setGroupFilter] = useState<string | null>(null);
  const [sheet, setSheet] = useState<{ item: ScheduleItem; isNew: boolean } | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [showPomodoro, setShowPomodoro] = useState(false);
  const [showTemplates, setShowTemplates] = useState(false);
  const [notesBoot, setNotesBoot] = useState(() => loadNotes());
  const [notes, setNotes] = useState<Note[]>(notesBoot.notes);
  const [showNotes, setShowNotes] = useState(false);
  const [themePref, setThemePref] = useState<ThemePreference>(() => loadThemePreference());
  const [pomodoro, setPomodoro] = useState<PomodoroRecord>(() => loadRecord());
  const [status, setStatus] = useState<NotificationStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  // One clock per toast. `remaining` is snapshotted the moment a finger lands, so the time the card
  // spent under a held finger is never charged to the user.
  const clocks = useRef(new Map<string, { deadline: number; remaining: number; timer: number | null }>());

  const armToast = useCallback((id: string, deadline: number) => {
    const clock = clocks.current.get(id);
    if (!clock) return;
    if (clock.timer !== null) window.clearTimeout(clock.timer);
    clock.deadline = deadline;
    clock.timer = window.setTimeout(() => {
      clocks.current.delete(id);
      setToasts((prev) => prev.filter((toast) => toast.id !== id));
    }, Math.max(0, deadline - Date.now()));
  }, []);

  const pushToast = useCallback(
    (title: string, body: string) => {
      const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
      const deadline = Date.now() + TOAST_LIFETIME_MS;
      clocks.current.set(id, { deadline, remaining: TOAST_LIFETIME_MS, timer: null });
      setToasts((prev) => [...prev.slice(-(MAX_VISIBLE_TOASTS - 1)), { id, title, body }]);
      armToast(id, deadline);
    },
    [armToast],
  );

  const pushToastGroup = useCallback(
    (title: string, lines: readonly string[]) => {
      if (lines.length === 0) return;
      const shown = lines.slice(0, GROUP_VISIBLE_LINES);
      const hidden = lines.length - shown.length;
      pushToast(title, hidden > 0 ? [...shown, `và ${hidden} nữa.`].join("\n") : shown.join("\n"));
    },
    [pushToast],
  );

  const dismissToast = useCallback((id: string) => {
    const clock = clocks.current.get(id);
    if (clock && clock.timer !== null) window.clearTimeout(clock.timer);
    clocks.current.delete(id);
    setToasts((prev) => prev.filter((toast) => toast.id !== id));
  }, []);

  const holdToast = useCallback((id: string) => {
    const clock = clocks.current.get(id);
    if (!clock) return;
    clock.remaining = owedMs(clock.deadline, Date.now());
    if (clock.timer !== null) window.clearTimeout(clock.timer);
    clock.timer = null;
  }, []);

  const releaseToast = useCallback(
    (id: string) => {
      const clock = clocks.current.get(id);
      if (!clock) return;
      armToast(id, resumeDeadline(Date.now(), clock.remaining));
    },
    [armToast],
  );

  // Eviction, dismissal and expiry all empty the stack from different directions; this is what keeps
  // the map from outliving a toast that left without going through `dismissToast`.
  useEffect(() => {
    const live = new Set(toasts.map((toast) => toast.id));
    for (const [id, clock] of clocks.current) {
      if (live.has(id)) continue;
      if (clock.timer !== null) window.clearTimeout(clock.timer);
      clocks.current.delete(id);
    }
  }, [toasts]);

  useEffect(() => {
    const map = clocks.current;
    return () => {
      for (const clock of map.values()) {
        if (clock.timer !== null) window.clearTimeout(clock.timer);
      }
      map.clear();
    };
  }, []);

  const changeTheme = useCallback((preference: ThemePreference) => {
    setThemePref(preference);
    saveThemePreference(preference);
  }, []);

  // Layout effect, not effect: the attribute has to be in place before the browser paints, or a
  // light-theme user gets a frame of the dark ground.
  useLayoutEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      document.documentElement.dataset.theme = resolveTheme(themePref, media.matches);
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) {
        meta.setAttribute(
          "content",
          getComputedStyle(document.documentElement).getPropertyValue("--color-ground").trim(),
        );
      }
    };
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [themePref]);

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

  useEffect(() => {
    if (boot.origin === "migrated") {
      pushToast(
        "Đã nâng lịch lên bản mới",
        `Đọc từ ${LEGACY_STORAGE_KEY}, ghi lại tại ${STORAGE_KEY}. Key cũ vẫn còn, khoá báo thức giữ nguyên.`,
      );
    }
    if (boot.origin === "corrupt" && boot.detail !== null) {
      pushToast("Lịch không đọc được — đã ngừng tự lưu", boot.detail);
    }
  }, [boot.origin, boot.detail, pushToast]);

  useEffect(() => {
    if (notesBoot.origin === "corrupt" && notesBoot.detail !== null) {
      pushToast("Ghi chú không đọc được — đã ngừng tự lưu", notesBoot.detail);
    }
  }, [notesBoot.origin, notesBoot.detail, pushToast]);

  // Persist and re-arm the alerts whenever the schedule changes (add / edit / delete / toggle / import).
  // A `corrupt` read stops here: writing the list that came out of a failed parse would delete the schedule.
  useEffect(() => {
    if (!autoSaveAllowed(boot.origin)) return;
    saveItems(items);
    let ignored = false;
    void syncNotifications(items).then((hint) => {
      if (hint && !ignored) pushToast("Báo thức", hint);
    });
    return () => {
      ignored = true;
    };
  }, [items, boot.origin, pushToast]);

  // Notes live on their own key: editing the schedule never rewrites them, and vice versa.
  useEffect(() => {
    if (!autoSaveAllowed(notesBoot.origin)) return;
    saveNotes(notes);
  }, [notes, notesBoot.origin]);

  // Pomodoro counts against the real wall clock: reopening the app two hours later still lands on the
  // right phase and the session is still written to the stats.
  useEffect(() => {
    const result = rollForward(pomodoro, now.getTime());
    if (result.record.session === pomodoro.session && !result.breakFinished) return;
    setPomodoro(result.record);
    if (result.committed > 0) {
      pushToast("Xong phiên tập trung", `Đã ghi nhận ${result.committed} phiên, tới giờ nghỉ.`);
    } else if (result.breakFinished) {
      pushToast("Hết giờ nghỉ", "Bắt đầu phiên mới khi bạn sẵn sàng.");
    }
  }, [now, pomodoro, pushToast]);

  useEffect(() => {
    saveRecord(pomodoro);
  }, [pomodoro]);

  // Every phase change (start / resume / break) re-arms the single alert that fires at endsAt.
  useEffect(() => {
    const session = pomodoro.session;
    if (!session || session.endsAt === null) {
      void cancelFocusAlert();
      return;
    }
    let ignored = false;
    void scheduleFocusAlert(session).then((hint) => {
      if (hint && !ignored) pushToast("Báo pomodoro", hint);
    });
    return () => {
      ignored = true;
    };
  }, [pomodoro.session, pushToast]);

  const counts = useMemo(() => {
    const table = new Array<number>(7).fill(0);
    for (const item of items) {
      for (const day of item.daysOfWeek) table[day] += 1;
    }
    return table;
  }, [items]);

  const dayItemsOnCalendar = useMemo(
    () => items.filter((item) => item.daysOfWeek.includes(selectedDay)),
    [items, selectedDay],
  );

  /**
   * The chip row sits directly under the day tabs and filters the day list, so it counts the day
   * rather than the whole schedule — "T5 14" next to "Tất cả · 15" reads as a miscount otherwise.
   * An active filter stays listed even when the selected day has none of it, so the chip is always
   * tappable off.
   */
  const groups = useMemo(() => {
    const present = existingGroups(dayItemsOnCalendar);
    return groupFilter && !present.includes(groupFilter) ? [...present, groupFilter] : present;
  }, [dayItemsOnCalendar, groupFilter]);

  const groupCounts = useMemo(() => {
    const table: Record<string, number> = {};
    for (const item of dayItemsOnCalendar) {
      const label = item.group.trim();
      if (label) table[label] = (table[label] ?? 0) + 1;
    }
    return table;
  }, [dayItemsOnCalendar]);

  const dayItems = useMemo(
    () =>
      dayItemsOnCalendar
        .filter((item) => groupFilter === null || item.group.trim() === groupFilter)
        .sort((a, b) => a.startTime.localeCompare(b.startTime) || a.title.localeCompare(b.title)),
    [dayItemsOnCalendar, groupFilter],
  );

  // The two ways a halted auto-save starts again: the person acts on a row, or restores a file. The damaged
  // bytes already live in the archive key by then, so what gets written from here on is the user's intent.
  const commitItems = (next: ScheduleItem[] | ((prev: ScheduleItem[]) => ScheduleItem[])) => {
    setBoot((prev) => (prev.origin === "corrupt" ? { ...prev, origin: "current" } : prev));
    setItems(next);
  };

  const commitNotes = (next: Note[] | ((prev: Note[]) => Note[])) => {
    setNotesBoot((prev) => (prev.origin === "corrupt" ? { ...prev, origin: "current" } : prev));
    setNotes(next);
  };

  const saveItem = (item: ScheduleItem) => {
    commitItems((prev) =>
      prev.some((entry) => entry.id === item.id)
        ? prev.map((entry) => (entry.id === item.id ? item : entry))
        : [...prev, item],
    );
    setSheet(null);
    pushToast("Đã lưu", `"${item.title}" · ${item.startTime}–${item.endTime}`);
  };

  const deleteItem = (id: string) => {
    const removed = items.find((entry) => entry.id === id);
    commitItems((prev) => prev.filter((entry) => entry.id !== id));
    setSheet(null);
    if (removed) pushToast("Đã xóa", `"${removed.title}" khỏi lịch.`);
  };

  const toggleItem = (id: string) => {
    commitItems((prev) =>
      prev.map((entry) => (entry.id === id ? { ...entry, enabled: !entry.enabled } : entry)),
    );
  };

  // Clearing the group filter is not cosmetic: a template row rarely carries the label that is
  // currently active, so without it the user applies a template and sees an unchanged list.
  const applyTemplate = (id: TemplateId) => {
    const template = templateById(id);
    const result = appendItems(items, template.items);
    commitItems(result.items);
    setGroupFilter(null);
    setShowTemplates(false);
    pushToastGroup("Bỏ qua mục mẫu", result.skipped);
    pushToast(
      "Đã thêm lịch mẫu",
      result.added.length > 0
        ? `${result.added.length} mục từ mẫu ${template.label}.`
        : `Mẫu ${template.label} không có mục hợp lệ nào.`,
    );
  };

  const clip = (value: string) => (value.length > 48 ? `${value.slice(0, 48)}…` : value);

  const addNote = (rawText: string) => {
    const created = createNote(rawText);
    if (!created) {
      pushToast("Chưa lưu", "Ghi chú trống nên không được thêm.");
      return;
    }
    commitNotes((prev) => sortNotes([...prev, created]));
    pushToast("Đã thêm ghi chú", clip(created.text));
  };

  const commitNoteEdit = (id: string, rawText: string) => {
    const current = notes.find((note) => note.id === id);
    const next = current ? editNote(current, rawText) : null;
    if (!next) {
      pushToast("Chưa lưu", "Ghi chú trống nên không được lưu.");
      return;
    }
    commitNotes((prev) => sortNotes(prev.map((note) => (note.id === id ? next : note))));
    pushToast("Đã lưu ghi chú", "Danh sách sắp xếp lại theo thời gian sửa.");
  };

  const pinNote = (id: string) => {
    commitNotes((prev) => sortNotes(prev.map((note) => (note.id === id ? togglePin(note) : note))));
  };

  const dropNote = (id: string) => {
    const removed = notes.find((note) => note.id === id);
    commitNotes((prev) => prev.filter((note) => note.id !== id));
    if (removed) pushToast("Đã xóa ghi chú", clip(removed.text));
  };

  const startFocus = (minutes: number) => {
    const preset = clampPreset(minutes);
    setPomodoro((prev) => ({ ...prev, presetMinutes: preset, session: startWork(preset, Date.now()) }));
    setShowPomodoro(true);
  };

  const pauseFocus = () =>
    setPomodoro((prev) => (prev.session ? { ...prev, session: pauseSession(prev.session, Date.now()) } : prev));

  const resumeFocus = () =>
    setPomodoro((prev) => (prev.session ? { ...prev, session: resumeSession(prev.session, Date.now()) } : prev));

  const completeFocus = () => {
    const result = completeNow(pomodoro, Date.now());
    setPomodoro(result.record);
    pushToast(
      result.early ? "Đã ghi nhận phiên" : "Không có gì để hoàn tất",
      result.early
        ? "Phiên tập trung được tính, tới giờ nghỉ."
        : "Chỉ phiên tập trung đang chạy mới được ghi nhận sớm.",
    );
  };

  const stopFocus = () => {
    setPomodoro((prev) => abandonSession(prev));
    pushToast("Đã dừng pomodoro", "Phiên hiện tại không được tính vào thống kê.");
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
    const json = serializeState(items, notes);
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
    const summary = `${items.length} mục lịch · ${notes.length} ghi chú`;
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(json).then(
        () =>
          pushToast("Đã xuất JSON", saved ? `File ${filename} (${summary}) + bản sao clipboard.` : `${summary} đã vào clipboard.`),
        () => pushToast("Đã xuất JSON", saved ? `File ${filename} (${summary}).` : "Trình duyệt chặn xuất file."),
      );
      return;
    }
    pushToast(
      "Đã xuất JSON",
      saved ? `File ${filename} (${summary}).` : "Trình duyệt chặn xuất file, hãy thử trên Android.",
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
    commitItems(result.items);
    setGroupFilter(null);
    // `null` is "this file says nothing about notes" (a v1/v2 file) — the stored notes must survive it.
    if (result.notes !== null) commitNotes(sortNotes(result.notes));
    pushToastGroup("Đã sửa khi import", result.warnings);
    pushToast(
      "Đã import",
      result.notes === null
        ? `${result.items.length} mục lịch, ghi chú giữ nguyên.`
        : `${result.items.length} mục lịch · ${result.notes.length} ghi chú.`,
    );
  };

  const today = now.getDay();
  const activeSession = pomodoro.session;
  const focusLabel = activeSession ? clockText(remainingMs(activeSession, now.getTime())) : "";

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="pt-safe sticky top-0 z-20 border-b border-line bg-ground/90 backdrop-blur">
        <div className="mx-auto flex w-full max-w-md items-center gap-3 px-4 py-3">
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
              {greetingFor(now.getHours())}
            </h1>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl leading-none font-semibold tabular-nums">{formatClock(now)}</span>
              <span className="whitespace-nowrap text-xs text-muted tabular-nums">
                {DAY_LABELS[today]}, {dateFormatter.format(now)}
              </span>
            </div>
          </div>

          <button
            type="button"
            aria-label="Mở pomodoro"
            aria-expanded={showPomodoro}
            onClick={() => setShowPomodoro(true)}
            className={`flex h-11 shrink-0 items-center gap-2 rounded-full border px-3 transition-colors ${
              activeSession ? "border-accent bg-accent/15 text-accent" : "border-line text-muted"
            }`}
          >
            <TimerIcon className="h-5 w-5" />
            {activeSession && <span className="text-xs font-semibold tabular-nums">{focusLabel}</span>}
          </button>

          <button
            type="button"
            aria-label="Mở ghi chú"
            aria-expanded={showNotes}
            onClick={() => setShowNotes(true)}
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border transition-colors ${
              showNotes ? "border-accent bg-accent/15 text-accent" : "border-line text-muted"
            }`}
          >
            <NotesIcon />
          </button>

          <button
            type="button"
            aria-label="Mở cài đặt"
            aria-expanded={showSettings}
            onClick={() => setShowSettings((open) => !open)}
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border transition-colors ${
              showSettings ? "border-accent bg-accent/15 text-accent" : "border-line text-muted"
            }`}
          >
            <SlidersIcon />
          </button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-md flex-1 space-y-4 px-4 pb-32 pt-4">
        <NowCard
          items={items}
          now={now}
          focusPreset={pomodoro.presetMinutes}
          onFocus={startFocus}
        />

        <DayTabs selected={selectedDay} today={today} counts={counts} onSelect={setSelectedDay} />

        <GroupChips
          groups={groups}
          active={groupFilter}
          counts={groupCounts}
          total={dayItemsOnCalendar.length}
          onSelect={setGroupFilter}
        />

        <section className="space-y-2">
          <h2 className="pt-1 text-xs font-semibold uppercase tracking-wide text-muted">
            Lịch {DAY_LABELS[selectedDay]} · {dayItems.length} mục
            {groupFilter && ` · ${groupFilter}`}
          </h2>
          {dayItems.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-line p-5 text-center text-sm text-muted">
              {groupFilter
                ? `Ngày này chưa có mục nào mang nhãn "${groupFilter}".`
                : "Ngày này chưa có mục nào. Chạm + để thêm."}
            </p>
          ) : (
            <ol className="space-y-1">
              {dayItems.map((item, index) => (
                <ItemRow
                  key={item.id}
                  item={item}
                  index={index}
                  isLast={index === dayItems.length - 1}
                  showGroup={groupFilter === null}
                  onEdit={() => setSheet({ item, isNew: false })}
                  onToggle={() => toggleItem(item.id)}
                />
              ))}
            </ol>
          )}
        </section>

        {showSettings && (
          <SettingsPanel
            status={status}
            busy={busy}
            theme={themePref}
            onThemeChange={changeTheme}
            onTest={handleTest}
            onResync={handleResync}
            onExport={handleExport}
            onImport={() => fileRef.current?.click()}
            onOpenTemplates={() => setShowTemplates(true)}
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
          className="pointer-events-auto flex h-12 w-12 items-center justify-center rounded-full bg-accent text-accent-ink shadow-lg active:scale-95"
        >
          <PlusIcon className="h-5 w-5" />
        </button>
      </div>

      {sheet && (
        <ItemSheet
          key={sheet.item.id}
          initial={sheet.item}
          isNew={sheet.isNew}
          allItems={items}
          onClose={() => setSheet(null)}
          onSave={saveItem}
          onDelete={() => deleteItem(sheet.item.id)}
        />
      )}

      {showNotes && (
        <NotesPanel
          notes={notes}
          onClose={() => setShowNotes(false)}
          onCreate={addNote}
          onEdit={commitNoteEdit}
          onTogglePin={pinNote}
          onDelete={dropNote}
        />
      )}

      {showTemplates && (
        <TemplateSheet onClose={() => setShowTemplates(false)} onApply={applyTemplate} />
      )}

      {showPomodoro && (
        <PomodoroPanel
          record={pomodoro}
          now={now}
          presetMinutes={pomodoro.presetMinutes}
          onPreset={(minutes) => setPomodoro((prev) => ({ ...prev, presetMinutes: clampPreset(minutes) }))}
          onStart={() => startFocus(pomodoro.presetMinutes)}
          onPause={pauseFocus}
          onResume={resumeFocus}
          onComplete={completeFocus}
          onStop={stopFocus}
          onClose={() => setShowPomodoro(false)}
        />
      )}

      <ToastStack
        toasts={toasts}
        onDismiss={dismissToast}
        onHold={holdToast}
        onRelease={releaseToast}
      />
    </div>
  );
}
