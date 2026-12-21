import { useState } from "react";
import type { Note } from "../types";
import { MAX_NOTE } from "../store";
import { CloseIcon, NotesIcon, PlusIcon, TrashIcon } from "./icons";

interface Props {
  notes: Note[];
  onClose: () => void;
  onCreate: (text: string) => void;
  onEdit: (id: string, text: string) => void;
  onTogglePin: (id: string) => void;
  onDelete: (id: string) => void;
}

const timeFormatter = new Intl.DateTimeFormat("vi-VN", {
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

const iconButton =
  "flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-line text-muted active:bg-raised";

export function NotesPanel({ notes, onClose, onCreate, onEdit, onTogglePin, onDelete }: Props) {
  const [composer, setComposer] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [armedDelete, setArmedDelete] = useState<string | null>(null);

  const composerBlank = composer.trim() === "";

  const submitComposer = () => {
    if (composerBlank) return;
    onCreate(composer);
    setComposer("");
  };

  const startEdit = (note: Note) => {
    setEditingId(note.id);
    setDraft(note.text);
    setArmedDelete(null);
  };

  const saveEdit = (id: string) => {
    if (draft.trim() === "") return;
    onEdit(id, draft);
    setEditingId(null);
    setDraft("");
  };

  return (
    <div className="animate-fade-in fixed inset-0 z-50 flex flex-col bg-ground">
      <header className="pt-safe flex shrink-0 items-center gap-3 border-b border-line px-4 py-3">
        <NotesIcon className="h-5 w-5 text-muted" />
        <h2 className="text-base font-semibold">Ghi chú · {notes.length}</h2>
        <button type="button" onClick={onClose} aria-label="Đóng màn ghi chú" className={`${iconButton} ml-auto`}>
          <CloseIcon />
        </button>
      </header>

      <div className="mx-auto flex w-full max-w-md flex-1 flex-col gap-3 overflow-y-auto px-4 py-4">
        <div className="space-y-2 rounded-3xl border border-line bg-surface p-4">
          <label className="block text-xs font-semibold uppercase tracking-wide text-muted" htmlFor="kronium-new-note">
            Ghi nhanh
          </label>
          <textarea
            id="kronium-new-note"
            value={composer}
            onChange={(event) => setComposer(event.target.value)}
            placeholder="Ví dụ: mua quà sinh nhật cho anh Hai"
            maxLength={MAX_NOTE}
            className="min-h-24 w-full resize-none rounded-2xl border border-line bg-raised px-3 py-2.5 text-[15px] text-ink outline-none focus:border-accent"
          />
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={submitComposer}
              disabled={composerBlank}
              className="flex min-h-11 items-center gap-2 rounded-2xl bg-accent px-4 text-sm font-semibold text-accent-ink disabled:opacity-40"
            >
              <PlusIcon className="h-4 w-4" /> Thêm ghi chú
            </button>
            <span className="text-[11px] tabular-nums text-muted">
              {composer.trim().length}/{MAX_NOTE}
            </span>
          </div>
        </div>

        {notes.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-line p-5 text-center text-sm text-muted">
            Chưa có ghi chú nào. Viết gì đó ở ô trên, hoặc import từ file JSON của Kronium.
          </p>
        ) : (
          <ul className="space-y-2">
            {notes.map((note) => {
              const editing = editingId === note.id;
              const armed = armedDelete === note.id;
              return (
                <li
                  key={note.id}
                  className={`space-y-2 rounded-3xl border bg-surface p-4 ${
                    note.pinned ? "border-accent/60" : "border-line"
                  }`}
                >
                  {editing ? (
                    <>
                      <textarea
                        value={draft}
                        onChange={(event) => setDraft(event.target.value)}
                        maxLength={MAX_NOTE}
                        className="min-h-24 w-full resize-none rounded-2xl border border-line bg-raised px-3 py-2.5 text-[15px] text-ink outline-none focus:border-accent"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => saveEdit(note.id)}
                          disabled={draft.trim() === ""}
                          className="min-h-11 flex-1 rounded-2xl bg-accent px-3 text-sm font-semibold text-accent-ink disabled:opacity-40"
                        >
                          Lưu
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="min-h-11 flex-1 rounded-2xl border border-line text-sm font-medium text-muted active:bg-raised"
                        >
                          Hủy
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => startEdit(note)}
                        aria-label={`Sửa ghi chú: ${note.text.slice(0, 40)}`}
                        className="block w-full whitespace-pre-wrap break-words text-left text-sm leading-relaxed text-ink"
                      >
                        {note.text}
                      </button>
                      <div className="flex items-center gap-2">
                        <span className="min-w-0 flex-1 truncate text-[11px] tabular-nums text-muted">
                          {note.pinned && <span className="mr-2 text-accent">đã ghim</span>}
                          sửa lúc {timeFormatter.format(new Date(note.updatedAt))}
                        </span>
                        <button
                          type="button"
                          aria-pressed={note.pinned}
                          onClick={() => onTogglePin(note.id)}
                          className={`${iconButton} ${note.pinned ? "border-accent text-accent" : ""}`}
                        >
                          <span className="text-xs font-semibold">Ghim</span>
                        </button>
                        <button
                          type="button"
                          aria-label={armed ? `Xác nhận xóa ghi chú ${note.id.slice(0, 8)}` : `Xóa ghi chú`}
                          onClick={() => (armed ? onDelete(note.id) : setArmedDelete(note.id))}
                          className={`${iconButton} ${armed ? "border-danger text-danger" : ""}`}
                        >
                          <TrashIcon className="h-4 w-4" />
                        </button>
                      </div>
                      {armed && (
                        <p className="text-xs text-danger">
                          Chạm biểu tượng thùng rác lần nữa để xóa.
                        </p>
                      )}
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
