import { describe, expect, expectTypeOf, test } from "vitest";
import { err, ok, type Result } from "@/domain/result.shared.ts";
import type { Db } from "@/modules/postgres/public.server.ts";
import { inResultTransaction } from "@/use-cases/support/result-transaction.server.ts";
import { isolatedDatabase } from "@tests/helpers/database";

const it = test.extend("db", async ({ onTestFinished }) => {
  const database = await isolatedDatabase("result");

  onTestFinished(() => database.close());
  await database.db.execute("create table entries (id integer primary key)");

  return database.db;
});

async function entries(db: Db) {
  const { rows } = await db.execute<{ id: number }>("select id from entries order by id");

  return rows;
}

describe("inResultTransaction", () => {
  it("при ok фиксирует запись и возвращает значение", async ({ db }) => {
    const result = await inResultTransaction(db, async (tx) => {
      await tx.execute("insert into entries values (1)");

      return ok(1);
    });

    expect(result).toStrictEqual(ok(1));
    expect(await entries(db)).toEqual([{ id: 1 }]);
  });

  it("при err откатывает запись и возвращает тот же отказ", async ({ db }) => {
    const failure = err({ code: "CONFLICT", id: 2 });

    const result = await inResultTransaction(db, async (tx) => {
      await tx.execute("insert into entries values (2)");

      return failure;
    });

    expect(result).toBe(failure);
    expect(await entries(db)).toEqual([]);
  });

  it("при исключении откатывает запись и пробрасывает ту же ошибку", async ({ db }) => {
    const exception = new Error("failure");

    await expect(
      inResultTransaction(db, async (tx) => {
        await tx.execute("insert into entries values (3)");

        throw exception;
      }),
    ).rejects.toBe(exception);

    expect(await entries(db)).toEqual([]);
  });

  it("пробрасывает ошибку PostgreSQL 23505 и откатывает запись", async ({ db }) => {
    await expect(
      inResultTransaction(db, async (tx) => {
        await tx.execute("insert into entries values (1)");
        await tx.execute("insert into entries values (1)");

        return ok();
      }),
    ).rejects.toMatchObject({ cause: { code: "23505" } });

    expect(await entries(db)).toEqual([]);
  });

  it("применяет режим чтения и уровень изоляции", async ({ db }) => {
    const result = await inResultTransaction(
      db,
      async (tx) => {
        const { rows } = await tx.execute<{ isolation: string; readonly: string }>(
          "select current_setting('transaction_isolation') as isolation, current_setting('transaction_read_only') as readonly",
        );

        return ok(rows[0]);
      },
      { isolationLevel: "repeatable read", readOnly: true },
    );

    expect(result).toStrictEqual(ok({ isolation: "repeatable read", readonly: "on" }));
  });

  it("при отказе откатывает до savepoint и сохраняет предыдущую запись", async ({ db }) => {
    await db.transaction(async (outer) => {
      await outer.execute("insert into entries values (1)");

      const result = await inResultTransaction(outer, async (tx) => {
        await tx.execute("insert into entries values (2)");

        return err({ code: "CANCELLED" });
      });

      expect(result).toStrictEqual(err({ code: "CANCELLED" }));
      expect(await entries(outer)).toEqual([{ id: 1 }]);
    });

    expect(await entries(db)).toEqual([{ id: 1 }]);
  });

  it("сохраняет типы number, void, кода и данных отказа", () => {
    const withValue = (db: Db, conflict: boolean) =>
      inResultTransaction(db, async () => (conflict ? err({ code: "CONFLICT", id: 2 }) : ok(1)));
    const withoutValue = (db: Db, cancelled: boolean) =>
      inResultTransaction(db, async () => (cancelled ? err({ code: "CANCELLED" }) : ok()));

    expectTypeOf(withValue).returns.toEqualTypeOf<
      Promise<Result<number, { readonly code: "CONFLICT"; readonly id: 2 }>>
    >();
    expectTypeOf(withoutValue).returns.toEqualTypeOf<
      Promise<Result<void, { readonly code: "CANCELLED" }>>
    >();
  });
});
