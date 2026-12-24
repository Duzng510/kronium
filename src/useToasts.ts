import { useCallback, useEffect, useRef, useState } from "react";
import type { ToastMessage } from "./types";
import { TOAST_LIFETIME_MS, owedMs, resumeDeadline } from "./toastDrag";
import { MAX_VISIBLE_TOASTS } from "./components/ToastStack";

/**
 * How many lines of a grouped warning stay on the card. Past this the count takes over, because a
 * fourth line pushes the card into the header of the screen it is meant to inform.
 */
const GROUP_VISIBLE_LINES = 3;

export interface ToastApi {
  toasts: ToastMessage[];
  pushToast: (title: string, body: string) => void;
  pushToastGroup: (title: string, lines: readonly string[]) => void;
  dismissToast: (id: string) => void;
  holdToast: (id: string) => void;
  releaseToast: (id: string) => void;
}

/**
 * The toast stack and one clock per card. `remaining` is snapshotted the moment a finger lands, so the
 * time a card spent under a held finger is never charged to the user.
 */
export function useToasts(): ToastApi {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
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

  return { toasts, pushToast, pushToastGroup, dismissToast, holdToast, releaseToast };
}
