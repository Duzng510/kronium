interface Write {
  key: string;
  value: string;
}

/**
 * A `Storage` stand-in that records every write, so a test can assert a write never happened rather than
 * only asserting what a read returned.
 */
export interface StorageProbe {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  clear(): void;
  key(index: number): string | null;
  readonly length: number;
  /** Calls to `setItem`, in order. */
  writes(): readonly Write[];
  /** Keys currently held. */
  snapshot(): Record<string, string>;
}

let restore: (() => void) | null = null;

export function installStorage(initial: Record<string, string> = {}): StorageProbe {
  const data = new Map<string, string>(Object.entries(initial));
  const recorded: Write[] = [];
  const probe: StorageProbe = {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      recorded.push({ key, value });
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
    clear: () => {
      data.clear();
    },
    key: (index) => [...data.keys()][index] ?? null,
    get length() {
      return data.size;
    },
    writes: () => recorded,
    snapshot: () => Object.fromEntries(data),
  };

  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    value: probe,
    configurable: true,
    writable: true,
  });
  restore = () => {
    if (previous) Object.defineProperty(globalThis, "localStorage", previous);
    else delete (globalThis as { localStorage?: unknown }).localStorage;
  };
  return probe;
}

export function uninstallStorage(): void {
  restore?.();
  restore = null;
}
