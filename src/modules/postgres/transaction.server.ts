import type { Db, Transaction } from "./pool.server.ts";

export type TransactionOptions = {
  isolationLevel?: "read committed" | "repeatable read" | "serializable";
  /** Только для новой транзакции. Savepoint наследует режим записи внешней. */
  readOnly?: boolean;
};

export async function runPostgresTransaction<T>(
  db: Db,
  run: (tx: Transaction) => Promise<T>,
  { isolationLevel = "read committed", readOnly = false }: TransactionOptions = {},
): Promise<T> {
  if ("rollback" in db) {
    // Savepoint наследует режим внешней транзакции. Не допускаем более слабую изоляцию.
    if (isolationLevel !== "read committed") {
      const { rows } = await db.execute<{ transaction_isolation: string }>(
        "show transaction_isolation",
      );
      const actual = rows[0].transaction_isolation;

      if (actual !== isolationLevel && actual !== "serializable") {
        throw new Error(
          `Требуется изоляция ${isolationLevel}, внешняя транзакция использует ${actual}`,
        );
      }
    }

    return db.transaction(run);
  }

  return db.transaction(run, {
    isolationLevel,
    accessMode: readOnly ? "read only" : undefined,
  });
}
