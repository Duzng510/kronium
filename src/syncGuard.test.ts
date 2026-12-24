import { describe, expect, it } from "vitest";
import { createSyncGuard } from "./syncGuard";

/** Runs that stay pending until the test releases them, so overlap and skipping are observable. */
function deferredRuns() {
  const pending: Array<() => void> = [];
  const state = { calls: 0, active: 0, peak: 0 };

  const run = (): Promise<string | null> => {
    state.calls += 1;
    state.active += 1;
    state.peak = Math.max(state.peak, state.active);
    return new Promise<string | null>((done) => {
      pending.push(() => {
        state.active -= 1;
        done(null);
      });
    });
  };

  return {
    state,
    run,
    releaseNext: () => pending.shift()?.(),
  };
}

const settled = () => new Promise((done) => setTimeout(done, 0));

describe("createSyncGuard", () => {
  it("has a real overlap to remove: the same runs without a guard interleave", async () => {
    const h = deferredRuns();

    const first = h.run();
    const second = h.run();
    await settled();
    expect(h.state.peak).toBe(2);

    h.releaseNext();
    h.releaseNext();
    await Promise.all([first, second]);
  });

  it("never lets two runs overlap", async () => {
    const h = deferredRuns();
    const guard = createSyncGuard(h.run);

    const first = guard();
    await settled();
    const second = guard();
    await settled();
    expect(h.state.calls).toBe(1);

    h.releaseNext();
    await settled();
    expect(h.state.calls).toBe(2);

    h.releaseNext();
    await Promise.all([first, second]);
    expect(h.state.peak).toBe(1);
  });

  it("drops a request that a newer one superseded while it waited", async () => {
    const h = deferredRuns();
    const guard = createSyncGuard(h.run);

    const running = guard();
    await settled();
    const superseded = guard();
    const newest = guard();
    h.releaseNext();
    await settled();
    expect(h.state.calls).toBe(2);

    h.releaseNext();
    expect(await Promise.all([running, superseded, newest])).toEqual([null, null, null]);
  });

  it("always runs the newest request when nothing else is waiting", async () => {
    let ran = 0;
    const guard = createSyncGuard(async () => {
      ran += 1;
      return null;
    });

    await guard();
    await guard();

    expect(ran).toBe(2);
  });

  it("keeps serving after a run that failed", async () => {
    let attempts = 0;
    const guard = createSyncGuard(async () => {
      attempts += 1;
      if (attempts === 1) throw new Error("plugin busy");
      return "ok";
    });

    const failed = await guard().catch((error: unknown) => (error as Error).message);
    expect(failed).toBe("plugin busy");
    expect(await guard()).toBe("ok");
  });
});
