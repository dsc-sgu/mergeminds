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
  mutate: browser
    ? [
        "src/modules/navigation/*.ui.tsx",
        "src/modules/markdown/*.ui.tsx",
        "src/modules/emoji-picker/*.ui.tsx",
      ]
    : [
        "src/modules/markdown/*.ui.tsx",
        "src/modules/emoji-picker/*.ui.tsx",
        "src/presentation/courses/*.ui.ts",
        "src/presentation/courses/*.ui.tsx",
        "src/routes/_authenticated*.tsx",
      ],
  reporters: ["clear-text", "html", "json"],
  htmlReporter: { fileName: `reports/mutation/${suite}.html` },
  jsonReporter: { fileName: `reports/mutation/${suite}.json` },
};
