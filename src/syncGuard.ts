/**
 * Serialise a request that rewrites shared state and let only the newest one through.
 *
 * Two overlapping runs of the same request interleave their reads and writes, so the older one — the one that
 * started first and finishes last — becomes the last writer. Chaining each run on the previous one means a run
 * never begins while another holds the state, and the generation counter means a request that was overtaken while
 * it waited is dropped instead of replaying work the newer request already covers.
 */
export function createSyncGuard<Args extends unknown[]>(
  run: (...args: Args) => Promise<string | null>,
): (...args: Args) => Promise<string | null> {
  let latest = 0;
  let tail: Promise<unknown> = Promise.resolve();

  return (...args: Args) => {
    const generation = (latest += 1);
    const result = tail.then(async () => (generation === latest ? run(...args) : null));
    // A failed run must not strand the requests queued behind it.
    tail = result.catch(() => null);
    return result;
  };
}
