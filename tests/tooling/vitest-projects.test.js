import assert from "node:assert/strict";
import { test } from "node:test";
import { spawnSync } from "node:child_process";
import { globSync } from "node:fs";
import { resolve, sep } from "node:path";

await test("unit проходит без Postgres и DB global setup", () => {
  const unavailable = "postgres://unavailable:unavailable@127.0.0.1:1/unavailable";

  const result = spawnSync("pnpm", ["test:unit"], {
    encoding: "utf8",
    env: {
      ...process.env,
      DATABASE_URL: unavailable,
      TEST_DATABASE_URL: unavailable,
      MM_TEST_TEMPLATE: "unit_must_not_use_a_template",
    },
  });

  assert.ifError(result.error);
  assert.equal(result.status, 0, `${result.stdout}${result.stderr}`);
});

await test("проекты не пересекаются и вместе включают все Vitest-файлы", () => {
  const list = (project) => {
    const result = spawnSync(
      resolve("node_modules/.bin/vitest"),
      ["list", "--filesOnly", "--json", ...(project ? ["--project", project] : [])],
      { encoding: "utf8" },
    );

    assert.ifError(result.error);
    assert.equal(result.status, 0, `${result.stdout}${result.stderr}`);

    return JSON.parse(result.stdout);
  };
  const unit = list("unit");
  const integration = list("integration");
  const all = list();
  const files = [...unit, ...integration].map(({ file }) => file);
  // Инвентаризация по дереву файлов не зависит от include в vitest.config.ts.
  const expected = globSync("{src,devtools,tests}/**/*.test.ts", {
    exclude: ["tests/browser/**", "tests/e2e/**"],
  }).map((path) => ({
    file: resolve(path),
    projectName: path.startsWith(`tests${sep}integration${sep}`) ? "integration" : "unit",
  }));

  assert.ok(unit.length > 0);
  assert.ok(integration.length > 0);
  assert.equal(new Set(files).size, files.length, "Файл попал в оба проекта");

  const byFile = (a, b) => a.file.localeCompare(b.file);

  assert.deepEqual([...unit, ...integration].sort(byFile), expected.sort(byFile));
  assert.deepEqual(all.sort(byFile), expected);
});
