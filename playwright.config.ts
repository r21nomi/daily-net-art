import { defineConfig } from "@playwright/test";

// The tests write to the database, so it must be a throwaway one, named explicitly.
const databaseUrl = process.env.E2E_DATABASE_URL;
if (!databaseUrl) throw new Error("Set E2E_DATABASE_URL to an empty, disposable Postgres database.");

const PORT = Number(process.env.E2E_PORT ?? 3291);
export const E2E_PASSWORD = "e2e-only-password";

export default defineConfig({
  testDir: "e2e",
  workers: 1,
  use: { baseURL: `http://localhost:${PORT}`, channel: "chrome", trace: "retain-on-failure" },
  webServer: {
    command: `npm run db:migrate && npm run db:seed && npm run build && npm run start -- -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    timeout: 180_000,
    env: {
      // Both are set so that a real URL in .env.local is never used.
      DATABASE_URL: databaseUrl,
      DATABASE_URL_UNPOOLED: databaseUrl,
      ADMIN_PASSWORD: E2E_PASSWORD,
      SESSION_SECRET: "e2e-only-secret-e2e-only-secret-1234",
    },
  },
});
