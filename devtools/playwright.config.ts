import { defineConfig } from "@playwright/test";
import { isDevDatabase } from "./safety.ts";

const database = process.env.DATABASE_URL;

if (
  !database ||
  !isDevDatabase(database) ||
  !new URL(database).pathname.startsWith("/mm_devtools_")
) {
  throw new Error("Запустите node devtools/run-browser.ts для создания отдельной БД");
}

export default defineConfig({
  testMatch: "course.spec.ts",
  workers: 1,
  use: { baseURL: "http://127.0.0.1:4317" },
  webServer: {
    command: "node devtools/test-server.ts",
    cwd: process.cwd(),
    url: "http://127.0.0.1:4317/health/ready",
    gracefulShutdown: { signal: "SIGTERM", timeout: 4000 },
    reuseExistingServer: false,
  },
});
