import { useState } from "react";
import type { TemplateId } from "../templates";
import { TEMPLATES } from "../templates";
import { DAY_BUCKETS, previewRows } from "../templateBuckets";
import { reminderLabel } from "../time";
import { colorFor } from "../theme";
import { CloseIcon } from "./icons";

interface Props {
  onClose: () => void;
  onApply: (id: TemplateId) => void;
}

export function TemplateSheet({ onClose, onApply }: Props) {
  const [picked, setPicked] = useState<TemplateId>(TEMPLATES[0].id);
  const template = TEMPLATES.find((entry) => entry.id === picked) ?? TEMPLATES[0];
  const lines = previewRows(template.items);

  return (
    <div className="fixed inset-0 z-40 flex flex-col justify-end">
      <button
        type="button"
        aria-label="Đóng form mẫu"
        onClick={onClose}
        className="animate-fade-in absolute inset-0 bg-black/65"
      />

      <form
        onSubmit={(event) => {
          event.preventDefault();
          onApply(template.id);
        }}
        className="animate-sheet-in relative mx-auto flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl border-t border-line bg-surface"
      >
        <header className="relative flex shrink-0 items-center gap-3 border-b border-line px-5 pb-4 pt-5">
          <span className="absolute left-1/2 top-2 h-1 w-10 -translate-x-1/2 rounded-full bg-line" />
          <h2 className="text-base font-semibold">Thời gian biểu mẫu</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="ml-auto flex h-11 w-11 items-center justify-center rounded-full text-muted active:bg-raised"
          >
            <CloseIcon />
          </button>
        </header>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5">
          <p className="text-sm text-muted">
            Chọn một mẫu để thêm các mục dưới đây vào lịch hiện có. Lịch đang có không bị xóa. Mỗi bloc lặp lại
            giống hệt cả bảy ngày; bloc kéo dài sang phần ngày sau chỉ được thêm một lần.
          </p>

          <div role="group" aria-label="Chọn mẫu lịch" className="grid grid-cols-2 gap-2">
            {TEMPLATES.map((entry) => {
              const active = entry.id === template.id;
              return (
                <button
                  key={entry.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setPicked(entry.id)}
                  className={`flex min-h-11 flex-col items-start gap-1 rounded-2xl border px-3 py-2.5 text-left transition-colors ${
                    active ? "border-accent bg-accent/15" : "border-line bg-raised"
                  }`}
                >
                  <span className={`text-sm font-semibold ${active ? "text-accent" : "text-ink"}`}>
                    {entry.label}
                  </span>
                  <span className="text-[11px] leading-tight text-muted">{entry.summary}</span>
                </button>
              );
            })}
          </div>

          <ol className="space-y-3">
            {DAY_BUCKETS.map((bucket, bucketIndex) => {
              const rows = lines.filter((line) => line.bucketIndex === bucketIndex);
              if (rows.length === 0) return null;
              return (
                <li key={bucket.id}>
                  <h3 className="mb-1.5 flex items-baseline gap-2 text-[11px] font-semibold uppercase tracking-wide text-muted">
                    {bucket.label}
                    <span className="font-normal normal-case tracking-normal opacity-70">{bucket.span}</span>
                  </h3>
                  <ul className="space-y-1">
                    {rows.map((line) => {
                      const row = template.items[line.rowIndex];
                      const color = colorFor(row.colorId);
                      if (line.stub) {
                        return (
                          <li
                            key={`${bucket.id}-${line.rowIndex}`}
                            aria-label={`${row.title} kéo dài sang ${bucket.label}`}
                            className={`flex items-center gap-2 rounded-2xl border border-dashed px-3 py-1.5 ${color.edge} ${color.tint}`}
                          >
                            <span className="min-w-0 flex-1 truncate text-[11px] text-muted">
                              {row.title} kéo dài đến {row.endTime}
                            </span>
                          </li>
                        );
                      }
                      return (
                        <li
                          key={`${bucket.id}-${line.rowIndex}`}
                          aria-label={`${row.title}, ${row.startTime} đến ${row.endTime}`}
                          className="flex items-center gap-3 rounded-2xl border border-line bg-ground/50 px-3 py-2.5"
                        >
                          <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${color.dot}`} />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium">{row.title}</span>
                            <span className="block truncate text-[11px] text-muted">
                              {row.startTime}–{row.endTime} · Cả tuần ·{" "}
                              {row.enabled ? reminderLabel(row.remindBeforeMinutes) : "Không báo thức"}
                            </span>
                          </span>
                          {row.group && (
                            <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] ${color.edge} ${color.tint}`}>
                              {row.group}
                            </span>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </li>
              );
            })}
          </ol>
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
            className="min-h-11 flex-1 rounded-2xl bg-accent text-sm font-semibold text-accent-ink"
          >
            Thêm {template.items.length} mục vào lịch
          </button>
        </footer>
      </form>
    </div>
  );
}
