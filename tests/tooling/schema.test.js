import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { globSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { test } from "node:test";
import { withFixture } from "./fixture-workspace.js";

await test("контракт клиента и типы defineTable", () => {
  withFixture(() => {
    writeFileSync(
      "src/presentation/courses/client-probe.ui.ts",
      `import { rpc } from "./client.ui.ts";

void rpc.get.call(9007199254740993n);
// @ts-expect-error ID в контракте — bigint, не строка.
void rpc.get.call("1");
// @ts-expect-error Процедуры нет в контракте.
void rpc.missing.call();
`,
    );
    writeFileSync(
      "src/data/table-probe.server.ts",
      `import { text, index } from "drizzle-orm/pg-core";
import { defineTable } from "./define-table.server.ts";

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

    execFileSync("oxlint", ["--type-aware", "--type-check", "--threads", "2", "src"], {
      stdio: "inherit",
    });
  });
});

await test("Drizzle Kit создаёт только выбранные поля аудита", () => {
  withFixture(() => {
    mkdirSync("src/data/fixture");
    writeFileSync(
      "src/data/fixture/schema.server.ts",
      `import { defineTable } from "../define-table.server.ts";

export const events = defineTable("events", { create: "system" }, {});
export const jobs = defineTable("jobs", { create: "system", update: "system" }, {});
export const notes = defineTable("notes", { create: "system", update: "user" }, {});
`,
    );

    execFileSync("pnpm", ["db:generate", "--name", "audit_probe"], { stdio: "inherit" });

    const files = globSync("migrations/*_audit_probe/migration.sql");

    assert.equal(files.length, 1);
    const sql = readFileSync(files[0], "utf8");

    for (const [table, columns] of Object.entries({
      events: ["id", "created_at"],
      jobs: ["id", "created_at", "updated_at"],
      notes: ["id", "created_at", "updated_at", "updated_by"],
    })) {
      const definition = sql.split(`CREATE TABLE "${table}" (`)[1]?.split("\n);")[0];

      assert.ok(definition, table);
      assert.deepEqual(
        [...definition.matchAll(/^\s*"([^"]+)"/gm)].map((match) => match[1]),
        columns,
      );
    }

    assert.match(sql, /FOREIGN KEY \("updated_by"\) REFERENCES "users"/);
  });
});
