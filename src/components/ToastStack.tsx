import type { ToastMessage } from "../types";
import { BellIcon } from "./icons";

interface Props {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export function ToastStack({ toasts, onDismiss }: Props) {
  if (toasts.length === 0) return null;
  return (
    <div
      aria-live="polite"
      className="pt-safe pointer-events-none fixed inset-x-0 top-0 z-50 mx-auto flex w-full max-w-md flex-col gap-2 px-4"
    >
      {toasts.map((toast) => (
        <button
          key={toast.id}
          type="button"
          onClick={() => onDismiss(toast.id)}
          className="animate-fade-in pointer-events-auto flex w-full items-start gap-3 rounded-2xl border border-line bg-surface/95 p-4 text-left shadow-lg backdrop-blur"
        >
          <BellIcon className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
          <span className="min-w-0">
            <span className="block text-sm font-semibold">{toast.title}</span>
            <span className="block text-xs text-muted">{toast.body}</span>
          </span>
        </button>
      ))}
    </div>
  );
}
