/**
 * The whole decision surface of swipe-to-dismiss, as pure arithmetic on numbers.
 *
 * Nothing here touches the DOM: the card measures itself and hands these functions a distance, a
 * velocity and its own width. That makes every threshold below testable in Node, and keeps the
 * component free of `if` chains that a gesture bug could hide inside.
 */

/** Below this travel a pointer sequence is still a tap, so the synthetic `click` must keep firing. */
export const TAP_SLOP_PX = 8;

/** A card dragged at least this far past its own tap slop keeps its distance from counting as a tap. */
export const DISMISS_DISTANCE_RATIO = 1 / 3;

/** Fling speed in px/ms that dismisses even when the card never reached the distance threshold. */
export const DISMISS_VELOCITY_PX_PER_MS = 0.6;

/** A pause this long before release means the finger stopped, so the last sample is not a fling. */
export const VELOCITY_STALE_MS = 100;

/**
 * A resumed toast never keeps less than this. Without a floor, holding a toast that was about to
 * expire releases it with ~0ms left and it vanishes the moment the finger lifts.
 */
export const MIN_RESUME_MS = 600;

/** Countdown from which every toast starts. One place, so the value quoted in docs stays true. */
export const TOAST_LIFETIME_MS = 6000;

/** How long the card's fly-out transition runs; the card is removed after this. Keep it equal to the
 * `duration-200` class the card carries, or the card disappears before it finishes travelling. */
export const LEAVE_MS = 200;

/** Extra travel past one card width, so the rounded corner clears the stack instead of stopping flush. */
export const EXIT_OVERSHOOT_PX = 24;

/**
 * Finger travel maps 1:1 onto the card until it reaches its own width, then it stops following.
 * There is no damping before the dismiss threshold on purpose: a lagging card reads as the app
 * ignoring the gesture.
 */
export function dragOffset(rawDx: number, width: number): number {
  if (!Number.isFinite(rawDx) || !(width > 0)) return 0;
  return Math.min(Math.max(rawDx, -width), width);
}

/** The card fades as it leaves, reaching `1 - MAX_FADE` exactly one card-width away. */
export function dragOpacity(offset: number, width: number): number {
  if (!(width > 0)) return 1;
  const ratio = Math.min(1, Math.abs(offset) / width);
  return 1 - MAX_FADE * ratio;
}

const MAX_FADE = 0.6;

/** Distance always dismisses; a fling only counts when it points where the card actually is. */
export function shouldDismiss(dx: number, vx: number, width: number): boolean {
  if (!Number.isFinite(dx) || !Number.isFinite(vx) || !(width > 0)) return false;
  if (Math.abs(dx) >= width * DISMISS_DISTANCE_RATIO) return true;
  const distanceIsReal = Math.abs(dx) >= TAP_SLOP_PX;
  const flingIsFresh = Math.abs(vx) >= DISMISS_VELOCITY_PX_PER_MS && Math.sign(vx) === Math.sign(dx);
  return distanceIsReal && flingIsFresh;
}

/** -1 flies left, 1 flies right, 0 stays. The sign follows the card, not the last pointer sample. */
export function exitDirection(dx: number, vx: number): -1 | 0 | 1 {
  if (dx > 0) return 1;
  if (dx < 0) return -1;
  if (vx > 0) return 1;
  if (vx < 0) return -1;
  return 0;
}

/** Time still owed when a finger lands. Never negative, even for an already-expired deadline. */
export function owedMs(deadline: number, now: number): number {
  if (!Number.isFinite(deadline) || !Number.isFinite(now)) return 0;
  return Math.max(0, deadline - now);
}

/** A released, undismissed toast gets what it had left, but never less than the floor. */
export function resumeDeadline(now: number, remaining: number): number {
  const owed = Number.isFinite(remaining) ? Math.max(remaining, MIN_RESUME_MS) : MIN_RESUME_MS;
  return now + owed;
}

/** True when the pointer moved enough that the browser's follow-up `click` must be swallowed. */
export function isDragIntent(dx: number, dy: number): boolean {
  return Math.abs(dx) > TAP_SLOP_PX || Math.abs(dy) > TAP_SLOP_PX;
}

/**
 * Instantaneous velocity from the last move sample, zeroed when the finger rested first.
 * `lastDx`/`lastDt` are the delta since the previous sample, not since the press.
 */
export function sampleVelocity(lastDx: number, lastDt: number, sinceLastMove: number): number {
  if (!(lastDt > 0) || !Number.isFinite(lastDx)) return 0;
  if (sinceLastMove > VELOCITY_STALE_MS) return 0;
  return lastDx / lastDt;
}
