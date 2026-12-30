import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const cli = fileURLToPath(new URL("./review.mjs", import.meta.url));

function fixture(t) {
  const cwd = mkdtempSync(join(tmpdir(), "review-"));

  const env = Object.fromEntries(
    Object.entries(process.env).filter(([key]) => !key.startsWith("GIT_")),
  );

  t.after(() => rmSync(cwd, { recursive: true, force: true }));

  function git(...args) {
    return execFileSync(
      "git",
      [
        "-c",
        "core.hooksPath=/dev/null",
        "-c",
        "commit.gpgSign=false",
        "-c",
        "user.name=Demo",
        "-c",
        "user.email=demo@example.invalid",
        ...args,
      ],
      { cwd, env, encoding: "utf8" },
    ).trim();
  }

  git("init", "-q", "-b", "main");
  git("commit", "--allow-empty", "-qm", "base");
  git("switch", "-qc", "issue-42");

  function run(...args) {
    return spawnSync(process.execPath, [cli, "42", ...args], { cwd, env, encoding: "utf8" });
  }

  function review(...args) {
    const result = run(...args);

    assert.equal(result.status, 0, result.stderr);

    return JSON.parse(result.stdout);
  }

  return { cwd, git, run, review };
}

describe("Поэтапное ревью", () => {
  it("останавливается, сохраняет замечание и требует нового одобрения после исправления", (t) => {
    const { run, review } = fixture(t);

    review("submit", 0, "Хранить результат на сервере");
    review("note", 1, "Почему нужен сервер?");
    assert.equal(run("submit", 2, "План").status, 1);
    assert.equal(review().status, "waiting");

    review("changes", 2, "Убрать сетевой запрос");
    assert.equal(run("approve", 3, "ОК").status, 1);
    review("submit", 3, "Вычислять локально, вход уже доступен");
    assert.equal(run("approve", 1, "Старое одобрение").status, 1);

    const restored = review();

    assert.equal(restored.stage, "architecture");
    assert.equal(restored.status, "waiting");
    assert.equal(restored.history[2].text, "Убрать сетевой запрос");
    assert.equal(review("approve", 4, "Одобряю локальный расчёт").stage, "plan");
    assert.equal(run("submit", 5, "Пустой план").status, 1);
  });

  it("переоткрывает решение и сбрасывает зависимые согласования", (t) => {
    const { review, run } = fixture(t);

    review("submit", 0, "Локальный расчёт");
    review("approve", 1, "Да");
    review("submit", 2, "План", "Расчёт");
    review("approve", 3, "Да");
    assert.equal(run("reopen", 4, "Пропуск", "final").status, 1);

    const state = review("reopen", 4, "Изменились требования", "plan");

    assert.deepEqual(state.tasks, []);
    assert.equal(state.status, "working");
    assert.equal(state.stage, "plan");
    assert.equal(state.history[2].tasks[0], "Расчёт");
  });

  it("проводит две подзадачи через red и green в одном локальном аналоге PR", (t) => {
    const { cwd, git, review, run } = fixture(t);

    function accept(stage, evidence, ...tasks) {
      const current = review();

      assert.equal(current.stage, stage);
      const waiting = review("submit", current.revision, evidence, ...tasks);

      assert.equal(waiting.status, "waiting");
      assert.equal(waiting.stage, stage);
      assert.equal(run("submit", waiting.revision, "Дальше").status, 1);

      return review("approve", waiting.revision, "Одобряю " + stage);
    }

    accept("architecture", "Чистые функции над строками");
    const plan = review("submit", review().revision, "Начать с регистра", "Регистр", "Пробелы");

    review(
      "changes",
      plan.revision,
      "Сначала убрать пробелы, чтобы сохранить регистр на первом шаге",
    );
    accept(
      "plan",
      "Сначала пробелы, затем регистр",
      "Убрать пробелы",
      "Привести к нижнему регистру",
    );

    const pr = { head: git("branch", "--show-current"), base: "main", draft: true };
    const checks = [];
    const source = join(cwd, "normalize.mjs");
    const file = join(cwd, "check.mjs");
    let expression = "value";

    function implement() {
      writeFileSync(source, `export const normalize = value => ${expression};\n`);
    }

    implement();

    for (const [id, method, input] of [
      [1, "trim", " a "],
      [2, "toLowerCase", " A "],
    ]) {
      const expected = "a";

      if (id === 2) {
        accept("select/2", review().tasks[1]);
      }

      accept("design/" + id, "Использовать String.prototype." + method);
      accept("scenarios/" + id, JSON.stringify({ input, expected }));
      checks.push(`assert.equal(normalize(${JSON.stringify(input)}), "${expected}");`);
      const header =
        'import assert from "node:assert/strict";\nimport { normalize } from "./normalize.mjs";\n';

      writeFileSync(file, header + checks.join("\n"));
      const red = spawnSync(process.execPath, [file], { encoding: "utf8" });

      assert.equal(red.status, 1);
      assert.match(red.stderr, /ERR_ASSERTION/);
      assert.ok(red.stderr.includes(id === 1 ? "' a '" : "'A'"));
      accept("tests/" + id, red.stderr);

      expression += "." + method + "()";
      implement();
      execFileSync(process.execPath, [file]);
      git("add", "check.mjs", "normalize.mjs");
      git("commit", "-qm", "feat: " + review().tasks[id - 1]);
      accept("implementation/" + id, git("rev-parse", "HEAD"));
    }

    assert.equal(git("rev-list", "--count", pr.base + ".." + pr.head), "2");
    execFileSync(process.execPath, [file]);
    accept("final", git("diff", "--stat", pr.base, pr.head));
    assert.equal(review().status, "complete");
    pr.draft = false;
    review("note", review().revision, JSON.stringify(pr));
    assert.equal(JSON.parse(review().history.at(-1).text).draft, false);
  });
});
