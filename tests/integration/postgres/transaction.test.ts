import { expect, it } from "vitest";
import { isolatedDatabase, rollbackReadCommittedTest } from "../../helpers/database";
import { inTransaction } from "../../../src/modules/postgres/public.server.ts";

it("новая транзакция применяет режим чтения независимо от изоляции", async () => {
  const database = await isolatedDatabase("tx");

  try {
    const modes = await inTransaction(
      database.db,
      (tx) =>
        tx.execute<{ isolation: string; readonly: string }>(
          "select current_setting('transaction_isolation') as isolation, current_setting('transaction_read_only') as readonly",
        ),
      { readOnly: true },
    );

    expect(modes.rows).toEqual([{ isolation: "read committed", readonly: "on" }]);
  } finally {
    await database.close();
  }
});

it("savepoint не подменяет запрошенный repeatable read более слабой изоляцией", () =>
  rollbackReadCommittedTest(async ({ db }) => {
    await expect(
      inTransaction(db, async () => true, { isolationLevel: "repeatable read" }),
    ).rejects.toThrow("внешняя транзакция использует read committed");
  }));
