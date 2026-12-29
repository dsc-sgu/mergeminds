import { mkdtempSync, cpSync, symlinkSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export function withFixture(run) {
  const root = process.cwd();
  const directory = mkdtempSync(join(tmpdir(), "mm-fixture-"));

  try {
    for (const path of [
      "src",
      "devtools",
      "tests",
      "scripts",
      "migrations",
      "package.json",
      "commitlint.config.js",
      "drizzle.config.ts",
      "tsconfig.json",
      "vitest.config.ts",
      "vite.config.ts",
      "easement.yml",
      "easement.environments.yml",
      ".oxlintrc.json",
      ".gitignore",
    ]) {
      cpSync(path, join(directory, path), { recursive: true });
    }

    symlinkSync(join(root, "node_modules"), join(directory, "node_modules"), "dir");
    process.chdir(directory);

    run();
  } finally {
    process.chdir(root);
    rmSync(directory, { recursive: true, force: true });
  }
}
