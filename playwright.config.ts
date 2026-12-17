import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "test/page",
  fullyParallel: true,
  // Every test runs its own Tinymist and browser page; more at once would slow the drawing down.
  workers: process.env.CI ? 1 : 3,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: "list",
  use: { browserName: "chromium", headless: true },
});
