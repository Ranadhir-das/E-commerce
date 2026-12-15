import fs from "node:fs";
import { defineConfig } from "@playwright/test";

const systemChromePath =
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const hasSystemChrome = fs.existsSync(systemChromePath);

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 30000,
  reporter: [["list"]],
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:3000",
    trace: "off",
    launchOptions: hasSystemChrome
      ? { executablePath: systemChromePath }
      : undefined,
  },
  projects: [
    {
      name: "desktop-1440",
      use: { viewport: { width: 1440, height: 900 } },
    },
  ],
});
