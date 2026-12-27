import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  // Empties .dev-mail/ first so /dev/mail stays fast enough for the tests that wait on it.
  globalSetup: "./tests/e2e/global-setup.ts",
  fullyParallel: true,
  retries: 0,
  use: { baseURL: "http://localhost:3000" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "phone", use: { ...devices["iPhone 13"] } },
    { name: "tablet", use: { ...devices["iPad (gen 7)"] } },
  ],
  webServer: {
    // The database must be running first: pnpm db:up
    command: "pnpm db:seed && pnpm dev",
    url: "http://localhost:3000",
    reuseExistingServer: true,
    timeout: 120_000,
    // Inquiry e2e checks the agent notification in /dev/mail; the admin e2e signs in as admin@example.test. A server that is already running keeps its own env.
    env: { AGENT_NOTIFICATION_EMAIL: "agent@example.test", ADMIN_EMAILS: "admin@example.test" },
  },
});
