import { sql } from "drizzle-orm";
import { expect, expectTypeOf, it } from "vitest";
import { err, ok, type Result } from "@/domain/result.shared.ts";
import { inResultTransaction } from "@/use-cases/support/result-transaction.server.ts";
import { isolatedDatabase, rollbackTest } from "@tests/helpers/database";

it("ok фиксирует запись, err и исключение откатывают только свою транзакцию", async () => {
  const database = await isolatedDatabase("result");
  const { db } = database;

  try {
    await db.execute("create table entries (id integer primary key)");
    const failure = err({ code: "CONFLICT", id: 2 });
    const write = (id: number) =>
      inResultTransaction(db, async (tx) => {
        await tx.execute(sql`insert into entries values (${id})`);

        return id === 1 ? ok(id) : failure;
      });

    expectTypeOf(write).returns.toEqualTypeOf<Promise<Result<number, typeof failure.error>>>();
    expect(await write(1)).toStrictEqual(ok(1));
    expect(await write(2)).toBe(failure);

    const exception = new Error("failure");

    await expect(
      inResultTransaction(db, async (tx) => {
        await tx.execute("insert into entries values (3)");

        throw exception;
      }),
    ).rejects.toBe(exception);

    await expect(write(1)).rejects.toMatchObject({ cause: { code: "23505" } });
    expect((await db.execute<{ id: number }>("select id from entries")).rows).toEqual([{ id: 1 }]);
  } finally {
    await database.close();
  }
});

it("отказ откатывает до savepoint и сохраняет предыдущую запись", () =>
  rollbackTest("read committed", async ({ db }) => {
    await db.execute("create temporary table entries (id integer)");
    await db.execute("insert into entries values (1)");

    const result = await inResultTransaction(db, async (tx) => {
      await tx.execute("insert into entries values (2)");

      return err({ code: "CANCELLED" });
    });

    expect(result).toStrictEqual(err({ code: "CANCELLED" }));
    expect((await db.execute<{ id: number }>("select id from entries")).rows).toEqual([{ id: 1 }]);
  }));

it("передаёт режим чтения и изоляцию внешней транзакции", async () => {
  const database = await isolatedDatabase("modes");

  try {
    const result = await inResultTransaction(
      database.db,
      async (tx) => {
        const { rows } = await tx.execute<{ isolation: string; readonly: string }>(
          "select current_setting('transaction_isolation') as isolation, current_setting('transaction_read_only') as readonly",
        );

        return rows[0].isolation === "repeatable read" && rows[0].readonly === "on"
          ? ok()
          : err({ code: "WRONG_MODE" });
      },
      { isolationLevel: "repeatable read", readOnly: true },
    );

    expectTypeOf(result).toEqualTypeOf<Result<void, { readonly code: "WRONG_MODE" }>>();
    expect(result).toStrictEqual(ok());
  } finally {
    await database.close();
  }
});
