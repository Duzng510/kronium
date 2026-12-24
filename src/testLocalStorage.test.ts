import { afterEach, describe, expect, it } from "vitest";
import { installStorage, uninstallStorage } from "./testLocalStorage";

// Everything step 2 asserts about "a write did not happen" rides on this fake, so the fake is pinned first.
describe("testLocalStorage", () => {
  afterEach(() => uninstallStorage());

  it("replaces the global and hands the original descriptor back on uninstall", () => {
    const before = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
    const probe = installStorage({ "kronium:v2:items": "[]" });
    expect(localStorage.getItem("kronium:v2:items")).toBe("[]");
    expect(localStorage.getItem("missing")).toBeNull();
    uninstallStorage();
    expect(Object.getOwnPropertyDescriptor(globalThis, "localStorage")).toEqual(before);
    expect(probe.length).toBe(1);
    expect(probe.snapshot()).toEqual({ "kronium:v2:items": "[]" });
  });

  it("records every setItem in order, including a rewrite of the same key", () => {
    const probe = installStorage();
    localStorage.setItem("k", "1");
    localStorage.setItem("k", "2");
    localStorage.removeItem("k");
    expect(probe.writes()).toEqual([
      { key: "k", value: "1" },
      { key: "k", value: "2" },
    ]);
    expect(localStorage.getItem("k")).toBeNull();
  });

  it("walks keys like Storage does", () => {
    const probe = installStorage({ a: "1", b: "2" });
    expect(probe.length).toBe(2);
    expect(probe.key(0)).toBe("a");
    expect(probe.key(1)).toBe("b");
    expect(probe.key(9)).toBeNull();
    expect(probe.snapshot()).toEqual({ a: "1", b: "2" });
    probe.clear();
    expect(probe.length).toBe(0);
  });
});
