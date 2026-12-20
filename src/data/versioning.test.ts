import { index, integer, text } from "drizzle-orm/pg-core";
import { describe, expect, expectTypeOf, it } from "vitest";
import type { Transaction } from "../modules/postgres/public.server.ts";
import { defineTable } from "./define-table.server.ts";
import { updateVersioned, type VersionedUpdateResult } from "./versioning.server.ts";

describe("версионирование таблиц в defineTable и updateVersioned", () => {
  it("добавляет колонку version только при versioned: true и резервирует имя version", () => {
    const versioned = defineTable(
      "versioned_items",
      { create: "user", update: "user", versioned: true },
      { title: text().notNull() },
      (t) => [index("versioned_items_version_idx").on(t.version)],
    );
    const plain = defineTable(
      "plain_items",
      { create: "user", update: "user" },
      { title: text().notNull() },
    );

    expect(versioned.version.name).toBe("version");
    expect(versioned.version.notNull).toBe(true);
    expect(versioned.version.hasDefault).toBe(true);
    expect("version" in plain).toBe(false);

    expectTypeOf<typeof versioned.$inferSelect.version>().toEqualTypeOf<number>();
    expectTypeOf<typeof versioned.$inferInsert.version>().toEqualTypeOf<number | undefined>();

    // @ts-expect-error Без versioned: true колонка version отсутствует.
    expect(plain.version).toBeUndefined();

    // @ts-expect-error Имя version зарезервировано даже без versioned: true.
    defineTable("bad_plain", { create: "user" }, { version: integer().notNull() });

    // @ts-expect-error Имя version нельзя объявлять вручную вместе с versioned: true.
    defineTable("bad_versioned", { create: "user", versioned: true }, { version: integer() });
  });

  it("типобезопасно ограничивает updateVersioned версионируемыми таблицами и допустимым patch", () => {
    const versioned = defineTable(
      "versioned_records",
      { create: "user", update: "user", versioned: true },
      { title: text().notNull() },
    );
    const plain = defineTable(
      "plain_records",
      { create: "user", update: "user" },
      { title: text().notNull() },
    );

    const checkTypes = (tx: Transaction) => {
      const result = updateVersioned(tx, versioned, 1n, 1, { title: "Новое" });

      expectTypeOf(result).toEqualTypeOf<Promise<VersionedUpdateResult>>();

      // @ts-expect-error Таблица без versioned: true не подходит для updateVersioned.
      void updateVersioned(tx, plain, 1n, 1, { title: "Новое" });

      // @ts-expect-error Поле version вычисляется внутри updateVersioned, не передаётся в patch.
      void updateVersioned(tx, versioned, 1n, 1, { title: "Новое", version: 2 });

      // @ts-expect-error Поле id нельзя менять в patch.
      void updateVersioned(tx, versioned, 1n, 1, { id: 2n, title: "Новое" });

      // @ts-expect-error Поля создания нельзя менять в patch.
      void updateVersioned(tx, versioned, 1n, 1, { createdAt: new Date(), title: "Новое" });
    };

    expect(typeof checkTypes).toBe("function");
  });
});
