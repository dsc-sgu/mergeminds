import { homedir } from "node:os";
import { join } from "node:path";

const suite = process.env.MUTATION_SUITE;
const browser = suite === "browser";
const config = browser ? "playwright.browser.config.ts" : "playwright.config.ts";

export default {
  // Vite и Nitro должны загружать зависимости из самой копии проекта.
  symlinkNodeModules: false,
  buildCommand: "pnpm install --offline --frozen-lockfile --ignore-scripts",
  testRunner: "command",
  plugins: ["./scripts/stryker-route-id.js"],
  ignorers: ["route-id"],
  commandRunner: {
    command: `node node_modules/@playwright/test/cli.js test -c ${config} --workers=1 --max-failures=1 --reporter=list --grep "$MUTATION_GREP"`,
  },
  coverageAnalysis: "off",
  concurrency: 1,
  timeoutMS: 45000,
  ignorePatterns: [".claude", ".agents", "reports", ".stryker-tmp", ".output", "test-results"],
  tempDirName: join(
    process.env.XDG_CACHE_HOME || join(homedir(), ".cache"),
    "mergeminds-stryker",
    suite,
  ),
  mutate: [
    "src/modules/**/*.{ui,shared}.{ts,tsx}",
    ...(!browser
      ? ["src/{presentation,ui,api}/**/*.{ts,tsx}", "src/routes/_authenticated{,.*,/**/*}.tsx"]
      : []),
    "!src/**/*.{test,spec,d}.{ts,tsx}",
    "!src/modules/**/public.*.ts",
    "!src/modules/navigation/types.shared.ts",
  ],
  reporters: ["clear-text", "html", "json"],
  htmlReporter: { fileName: `reports/mutation/${suite}.html` },
  jsonReporter: { fileName: `reports/mutation/${suite}.json` },
};
