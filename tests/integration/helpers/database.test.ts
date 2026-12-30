import { describe, expect, it } from "vitest";
import {
  isolatedDatabase,
  rollbackReadCommittedTest,
  rollbackRepeatableReadTest,
} from "../../helpers/database";
import { connect } from "../../../src/modules/postgres/public.server.ts";

describe("isolatedDatabase", () => {
  it("database.close() удаляет БД после закрытия дополнительных соединений", async () => {
    const admin = connect(process.env.TEST_DATABASE_URL ?? "postgres://mm:mm@127.0.0.1:54329/mm");

    try {
      for (let iteration = 0; iteration < 10; iteration++) {
        const database = await isolatedDatabase("lifecycle");
        const second = connect(database.url);

        await Promise.all([database.pool.query("SELECT 1"), second.pool.query("SELECT 1")]);
        await second.pool.end();
        await database.close();

        const name = new URL(database.url).pathname.slice(1);
        const result = await admin.pool.query(
          "SELECT datname FROM pg_database WHERE datname = $1",
          [name],
        );

        expect(result.rows).toEqual([]);
      }
    } finally {
      await admin.pool.end();
    }
  });
});

it.each([
  { rollback: rollbackReadCommittedTest, isolation: "read committed" },
  { rollback: rollbackRepeatableReadTest, isolation: "repeatable read" },
])("обёртка запускает тест в транзакции $isolation", async ({ rollback, isolation }) => {
  expect.assertions(1);

  await rollback(async ({ db }) => {
    const { rows } = await db.execute<{ transaction_isolation: string }>(
      "show transaction_isolation",
    );

    expect(rows).toEqual([{ transaction_isolation: isolation }]);
  });
});
