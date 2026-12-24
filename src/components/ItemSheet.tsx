import { useState } from "react";
import type { ReactNode } from "react";
import type { ScheduleItem } from "../types";
import {
  DAY_LABELS,
  REMINDER_CHOICES,
  WEEK_ORDER,
  endsAfterStart,
  isValidTime,
  reminderLabel,
} from "../time";
import { MAX_GROUP, MAX_NOTE, MAX_TITLE } from "../store";
import { colorFor, existingGroups, ITEM_COLORS } from "../theme";
import { CloseIcon, TrashIcon } from "./icons";

interface Props {
  initial: ScheduleItem;
  isNew: boolean;
  allItems: ScheduleItem[];
  onClose: () => void;
  onSave: (item: ScheduleItem) => void;
  onDelete: () => void;
}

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

export function ItemSheet({ initial, isNew, allItems, onClose, onSave, onDelete }: Props) {
  const [draft, setDraft] = useState<ScheduleItem>(initial);
  const [armDelete, setArmDelete] = useState(false);
  const groups = existingGroups(allItems);
  const activeColor = colorFor(draft.colorId);

  const patch = (changes: Partial<ScheduleItem>) => setDraft((prev) => ({ ...prev, ...changes }));

  const toggleDay = (day: number) => {
    const days = draft.daysOfWeek.includes(day)
      ? draft.daysOfWeek.filter((entry) => entry !== day)
      : [...draft.daysOfWeek, day];
    patch({ daysOfWeek: [...days].sort((a, b) => a - b) });
  };

  const titleError = draft.title.trim() === "" ? "Nhập tiêu đề cho mục lịch." : undefined;
  const timeError =
    !isValidTime(draft.startTime) || !isValidTime(draft.endTime)
      ? "Giờ phải theo dạng HH:mm."
      : !endsAfterStart(draft.startTime, draft.endTime)
        ? "Giờ kết thúc phải lớn hơn giờ bắt đầu."
        : undefined;
  const daysError = draft.daysOfWeek.length === 0 ? "Chọn ít nhất một thứ trong tuần." : undefined;
  const remindError =
    !Number.isInteger(draft.remindBeforeMinutes) ||
    draft.remindBeforeMinutes < 0 ||
    draft.remindBeforeMinutes > 1439
      ? "Số phút nhắc phải trong khoảng 0–1439."
      : undefined;

  const canSave = !titleError && !timeError && !daysError && !remindError;

  const submit = () => {
    if (!canSave) return;
    onSave({
      ...draft,
      title: draft.title.trim(),
      note: draft.note.trim(),
      group: draft.group.trim().slice(0, MAX_GROUP),
      daysOfWeek: [...draft.daysOfWeek].sort((a, b) => a - b),
    });
  };

  return (
    <div className="fixed inset-0 z-40 flex flex-col justify-end">
      <button
        type="button"
        aria-label="Đóng form"
        onClick={onClose}
        className="animate-fade-in absolute inset-0 bg-black/65"
      />

      <form
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
        className="animate-sheet-in relative mx-auto flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl border-t border-line bg-surface"
      >
        <span aria-hidden="true" className={`absolute inset-x-0 top-0 z-10 h-1 ${activeColor.dot}`} />
        <header className="relative flex shrink-0 items-center gap-3 border-b border-line px-5 pb-4 pt-5">
          <span className="absolute left-1/2 top-2 h-1 w-10 -translate-x-1/2 rounded-full bg-line" />
          <h2 className="text-base font-semibold">{isNew ? "Thêm mục lịch" : "Sửa mục lịch"}</h2>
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
          <Field label="Tiêu đề" hint={titleError}>
            <input
              className={inputClass}
              aria-label="Tiêu đề mục lịch"
              value={draft.title}
              onChange={(event) => patch({ title: event.target.value })}
              placeholder="Ví dụ: Học Tiếng Anh"
              maxLength={MAX_TITLE}
            />
          </Field>

          <Field label={`Màu · ${activeColor.name}`}>
            <div role="group" aria-label="Chọn màu cho mục" className="grid grid-cols-4 gap-2">
              {ITEM_COLORS.map((color) => {
                const selected = color.id === draft.colorId;
                return (
                  <button
                    key={color.id}
                    type="button"
                    aria-pressed={selected}
                    aria-label={`Màu ${color.name}`}
                    onClick={() => patch({ colorId: color.id })}
                    className={`flex min-h-11 flex-col items-center justify-center gap-1.5 rounded-xl border px-1 transition-colors ${
                      selected ? `${color.edge} ${color.tint}` : "border-line bg-raised"
                    }`}
                  >
                    <span className={`h-2.5 w-8 rounded-full ${color.dot}`} />
                    <span className="text-[10px] leading-none text-muted">{color.name}</span>
                  </button>
                );
              })}
            </div>
          </Field>

          <Field label="Nhãn nhóm (tuỳ chọn)">
            <input
              className={inputClass}
              aria-label="Nhãn nhóm"
              list="kronium-group-suggestions"
              value={draft.group}
              onChange={(event) => patch({ group: event.target.value })}
              placeholder="Ví dụ: Môn chính, Học thêm, Thể dục"
              maxLength={MAX_GROUP}
            />
            <datalist id="kronium-group-suggestions">
              {groups.map((group) => (
                <option key={group} value={group} />
              ))}
            </datalist>
          </Field>

          <Field label="Thứ lặp lại" hint={daysError}>
            <div role="group" aria-label="Chọn thứ lặp lại" className="flex gap-2">
              {WEEK_ORDER.map((day) => {
                const active = draft.daysOfWeek.includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleDay(day)}
                    className={`min-h-11 flex-1 rounded-xl border text-sm font-semibold transition-colors ${
                      active
                        ? "border-accent bg-accent text-accent-ink"
                        : "border-line bg-raised text-muted"
                    }`}
                  >
                    {DAY_LABELS[day]}
                  </button>
                );
              })}
            </div>
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Bắt đầu">
              <input
                type="time"
                className={inputClass}
                aria-label="Giờ bắt đầu"
                value={draft.startTime}
                onChange={(event) => patch({ startTime: event.target.value })}
              />
            </Field>
            <Field label="Kết thúc">
              <input
                type="time"
                className={inputClass}
                aria-label="Giờ kết thúc"
                value={draft.endTime}
                onChange={(event) => patch({ endTime: event.target.value })}
              />
            </Field>
          </div>
          {timeError && <p className="-mt-3 text-xs text-danger">{timeError}</p>}

          <Field label={`Nhắc trước · ${reminderLabel(draft.remindBeforeMinutes)}`}>
            <div className="space-y-3">
              <div role="group" aria-label="Chọn mốc nhắc nhanh" className="no-scrollbar flex gap-2 overflow-x-auto">
                {REMINDER_CHOICES.map((minutes) => (
                  <button
                    key={minutes}
                    type="button"
                    aria-pressed={draft.remindBeforeMinutes === minutes}
                    onClick={() => patch({ remindBeforeMinutes: minutes })}
                    className={`min-h-11 shrink-0 whitespace-nowrap rounded-xl border px-3 text-sm transition-colors ${
                      draft.remindBeforeMinutes === minutes
                        ? "border-accent bg-accent/15 text-accent"
                        : "border-line bg-raised text-muted"
                    }`}
                  >
                    {reminderLabel(minutes)}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-3">
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={1439}
                  step={1}
                  aria-label="Số phút nhắc trước"
                  className={`${inputClass} w-32`}
                  value={draft.remindBeforeMinutes}
                  onChange={(event) => {
                    const parsed = Number.parseInt(event.target.value, 10);
                    patch({ remindBeforeMinutes: Number.isNaN(parsed) ? 0 : parsed });
                  }}
                />
                <span className="text-sm text-muted">phút (0–1439)</span>
              </div>
              {remindError && <p className="text-xs text-danger">{remindError}</p>}
            </div>
          </Field>

          <Field label="Ghi chú (tuỳ chọn)">
            <textarea
              className={`${inputClass} min-h-24 resize-none py-3`}
              aria-label="Ghi chú"
              value={draft.note}
              onChange={(event) => patch({ note: event.target.value })}
              placeholder="Ví dụ: Ôn từ vựng IELTS"
              maxLength={MAX_NOTE}
            />
          </Field>

          {!isNew && (
            <button
              type="button"
              onClick={() => (armDelete ? onDelete() : setArmDelete(true))}
              className={`flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl border text-sm font-medium ${
                armDelete ? "border-danger bg-danger/15 text-danger" : "border-line text-muted"
              }`}
            >
              <TrashIcon className="h-4 w-4" />
              {armDelete ? "Chạm lại lần nữa để xóa" : "Xóa mục lịch"}
            </button>
          )}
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
            disabled={!canSave}
            className="min-h-11 flex-1 rounded-2xl bg-accent text-sm font-semibold text-accent-ink disabled:opacity-40"
          >
            {isNew ? "Thêm vào lịch" : "Lưu thay đổi"}
          </button>
        </footer>
      </form>
    </div>
  );
}
