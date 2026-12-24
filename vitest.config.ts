import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    // Every module under test here is storage or arithmetic. A DOM environment would mean installing
    // `jsdom`, which T009 step 1 declined: the rendered UI is verified in a real browser instead.
    environment: "node",
    clearMocks: true,
  },
});
