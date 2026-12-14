import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  use: {
    channel: process.env.BROWSER_CHANNEL || undefined,
    viewport: { width: 1440, height: 900 },
  },
});
