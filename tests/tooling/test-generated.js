import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import { withFixture } from "./fixture-workspace.js";

for (const options of [
  {},
  { updatedAt: true },
  { updatedBy: true },
  { updatedAt: true, updatedBy: true },
]) {
  withFixture(
    () => {
      for (const args of [["procedure", "course-notes", "publish"]]) {
        const result = spawnSync(process.execPath, ["scripts/generate.js", ...args], {
          stdio: "inherit",
        });

        if (result.status !== 0) {
          throw new Error(`Не прошла генерация: ${args.join(" ")}`);
        }
      }

      const listed = spawnSync(
        resolve("node_modules/.bin/vitest"),
        ["list", "--filesOnly", "--json"],
        { encoding: "utf8" },
      );

      assert.equal(listed.status, 0, listed.stdout + listed.stderr);
      assert.deepEqual(
        JSON.parse(listed.stdout).filter(({ file }) => file.includes("/course-notes/")),
        [
          {
            file: resolve("src/presentation/course-notes/api.integration.test.ts"),
            projectName: "integration",
          },
        ],
      );

      // Серверный обработчик может использовать типы юзкейса без ручного интерфейса.
      writeFileSync(
        "src/presentation/course-notes/types-probe.server.ts",
        `import type { run } from "../../use-cases/course-notes/list.server.ts";

export type ListResult = Awaited<ReturnType<typeof run>>;
`,
      );

      // Клиент доступен внутри своего модуля, без обратного импорта app.
      writeFileSync(
        "src/presentation/course-notes/client-probe.ui.ts",
        `import { courseNotesRpc } from "./client.ui.ts";

const id = 9007199254740993n;

void courseNotesRpc.get.call({ id });
void courseNotesRpc.publish.call({});
// @ts-expect-error ID в контракте — bigint, не строка.
void courseNotesRpc.get.call({ id: "1" });
// @ts-expect-error Процедуры нет в контракте.
void courseNotesRpc.missing.call();
`,
      );

      writeFileSync(
        "src/data/course-notes/table-probe.server.ts",
        `import { text, index } from "drizzle-orm/pg-core";
import { defineTable } from "../define-table.server.ts";

const logs = defineTable("logs", { create: "system", softDelete: "system" }, {
  message: text().notNull(),
}, (t) => [
  index("deleted_logs").on(t.deletedAt, t.message),
  // @ts-expect-error Системное удаление не добавляет автора.
  index("missing_author").on(t.deletedBy),
]);

const entry: typeof logs.$inferInsert = { message: "test" };

// @ts-expect-error Поля обновления не включены.
entry.updatedAt = new Date();
// @ts-expect-error Предметные колонки не могут заменить идентификатор.
defineTable("bad_id", { create: "user" }, { id: text() });
// @ts-expect-error Поля удаления зарезервированы даже без softDelete.
defineTable("bad_delete", { create: "user" }, { deletedAt: text() });
// @ts-expect-error Поле version зарезервировано даже без versioned.
defineTable("bad_version", { create: "user" }, { version: text() });
`,
      );

      // Проверить PostgreSQL и API на значениях выше Number.MAX_SAFE_INTEGER.
      const folder = readdirSync("migrations").find((name) =>
        name.endsWith("_create_course_notes"),
      );

      if (!folder) {
        throw new Error("Drizzle Kit не создал миграцию");
      }

      const migration = `migrations/${folder}/migration.sql`;
      const sql = readFileSync(migration, "utf8");

      assert.equal(sql.includes('"updated_at"'), Boolean(options.updatedAt || options.updatedBy));
      assert.equal(sql.includes('"updated_by"'), Boolean(options.updatedBy));
      assert.doesNotMatch(sql, /"created_by"|"deleted_at"|"deleted_by"/);

      writeFileSync(migration, sql.replace("START WITH 1", "START WITH 9007199254740993"));
      for (const { command, args } of [
        {
          command: "oxlint",
          args: ["--type-aware", "--type-check", "--threads", "2", "src"],
        },
        {
          command: "node",
          args: ["scripts/generate.js", "screen", "course-notes"],
        },
        // Типы нового маршрута обновляет Vite при запуске приложения.
        { command: "oxlint", args: ["--threads", "2", "src"] },
        { command: "easement", args: ["check"] },
        { command: "easement", args: ["check", "-c", "easement.environments.yml"] },
        { command: "vitest", args: ["run", "--project", "integration"] },
      ]) {
        const executable =
          command === "easement" ? command : resolve(`node_modules/.bin/${command}`);
        const result = spawnSync(command === "node" ? process.execPath : executable, args, {
          stdio: "inherit",
        });

        if (result.status !== 0) {
          throw new Error(`Не прошла проверка сгенерированного модуля: ${command}`);
        }
      }
    },
    { ...options, moduleName: "course-notes" },
  );
}
