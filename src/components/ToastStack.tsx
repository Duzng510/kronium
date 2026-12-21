import { useEffect, useRef, useState } from "react";
import type { MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from "react";
import type { ToastMessage } from "../types";
import { BellIcon } from "./icons";
import {
  EXIT_OVERSHOOT_PX,
  LEAVE_MS,
  dragOffset,
  dragOpacity,
  exitDirection,
  isDragIntent,
  sampleVelocity,
  shouldDismiss,
} from "../toastDrag";

/** The stack holds three cards; anything older is evicted, so noisy paths group instead of pushing. */
export const MAX_VISIBLE_TOASTS = 3;

interface Props {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
  /** Freeze this toast's countdown for as long as a finger owns it. */
  onHold: (id: string) => void;
  /** Hand back whatever the toast still owed when the finger left. */
  onRelease: (id: string) => void;
}

type Phase = "idle" | "drag" | "leave";

interface Drag {
  pointerId: number;
  startX: number;
  startY: number;
  lastX: number;
  lastTime: number;
  /** Last forward-moving sample: the fling is measured from it, not from press to release. */
  lastDx: number;
  lastDt: number;
  lastMoveTime: number;
  width: number;
}

export function ToastStack({ toasts, onDismiss, onHold, onRelease }: Props) {
  if (toasts.length === 0) return null;
  return (
    <div
      aria-live="polite"
      className="pt-safe pointer-events-none fixed inset-x-0 top-0 z-50 mx-auto flex w-full max-w-md flex-col gap-2 px-4"
    >
      {toasts.map((toast) => (
        <ToastCard
          key={toast.id}
          toast={toast}
          onDismiss={onDismiss}
          onHold={onHold}
          onRelease={onRelease}
        />
      ))}
    </div>
  );
}

interface CardProps {
  toast: ToastMessage;
  onDismiss: (id: string) => void;
  onHold: (id: string) => void;
  onRelease: (id: string) => void;
}

function ToastCard({ toast, onDismiss, onHold, onRelease }: CardProps) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [offset, setOffset] = useState(0);
  const [opacity, setOpacity] = useState(1);
  const drag = useRef<Drag | null>(null);
  /** Written by the gesture, read by the `click` the browser fires right after `pointerup`. */
  const swiped = useRef(false);
  const leaveTimer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (leaveTimer.current !== null) window.clearTimeout(leaveTimer.current);
    },
    [],
  );

  const handlePointerDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    // One pointer owns the card for its whole life: a second finger must not retarget a moving card.
    if (drag.current !== null) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const width = event.currentTarget.getBoundingClientRect().width;
    drag.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastTime: event.timeStamp,
      lastDx: 0,
      lastDt: 0,
      lastMoveTime: event.timeStamp,
      width,
    };
    swiped.current = false;
    event.currentTarget.setPointerCapture(event.pointerId);
    setPhase("drag");
    onHold(toast.id);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const current = drag.current;
    if (current === null || current.pointerId !== event.pointerId) return;
    const dx = event.clientX - current.lastX;
    const dt = event.timeStamp - current.lastTime;
    if (dt > 0) {
      current.lastDx = dx;
      current.lastDt = dt;
      current.lastMoveTime = event.timeStamp;
    }
    current.lastX = event.clientX;
    current.lastTime = event.timeStamp;
    const next = dragOffset(event.clientX - current.startX, current.width);
    setOffset(next);
    setOpacity(dragOpacity(next, current.width));
  };

  const endDrag = (event: ReactPointerEvent<HTMLButtonElement>, cancelled: boolean) => {
    const current = drag.current;
    if (current === null || current.pointerId !== event.pointerId) return;
    drag.current = null;

    const dx = event.clientX - current.startX;
    const dy = event.clientY - current.startY;
    swiped.current = isDragIntent(dx, dy);
    const velocity = sampleVelocity(current.lastDx, current.lastDt, event.timeStamp - current.lastMoveTime);

    if (cancelled || !shouldDismiss(dx, velocity, current.width)) {
      setOffset(0);
      setOpacity(1);
      setPhase("idle");
      onRelease(toast.id);
      return;
    }

    const direction = exitDirection(dx, velocity);
    setOffset(direction * (current.width + EXIT_OVERSHOOT_PX));
    setOpacity(0);
    setPhase("leave");
    leaveTimer.current = window.setTimeout(() => onDismiss(toast.id), LEAVE_MS);
  };

  const handleClick = (event: ReactMouseEvent<HTMLButtonElement>) => {
    if (swiped.current || phase === "leave") {
      swiped.current = false;
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    onDismiss(toast.id);
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(event) => endDrag(event, false)}
      onPointerCancel={(event) => endDrag(event, true)}
      onLostPointerCapture={(event) => endDrag(event, true)}
      className={`toast-card animate-fade-in touch-pan-y select-none pointer-events-auto flex w-full items-start gap-3 rounded-2xl border border-line bg-surface/95 p-4 text-left shadow-lg backdrop-blur ${
        phase === "drag"
          ? "transition-none"
          : phase === "leave"
            ? "pointer-events-none transition-[transform,opacity] duration-200 ease-out"
            : "transition-[transform,opacity] duration-200 ease-out"
      }`}
      style={{ transform: `translate3d(${offset}px, 0, 0)`, opacity }}
    >
      <BellIcon className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">{toast.title}</span>
        <span className="block whitespace-pre-line text-xs text-muted">{toast.body}</span>
      </span>
    </button>
  );
}
