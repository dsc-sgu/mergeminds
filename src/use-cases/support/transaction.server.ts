import { isResult } from "@/modules/result/public.shared.ts";
import {
  runPostgresTransaction,
  type TransactionOptions,
} from "@/modules/postgres/transaction.server.ts";
import type { Db, Transaction } from "@/modules/postgres/public.server.ts";

export async function inTransaction<T>(
  db: Db,
  run: (tx: Transaction) => Promise<T>,
  options?: TransactionOptions,
): Promise<T> {
  // Только этот вызов может перехватить свой сигнал отката.
  class Rollback extends Error {
    readonly result: T;

    constructor(result: T) {
      super();
      this.result = result;
    }
  }

  try {
    return await runPostgresTransaction(
      db,
      async (tx) => {
        const result = await run(tx);

        if (isResult(result) && !result.success) {
          throw new Rollback(result);
        }

        return result;
      },
      options,
    );
  } catch (error) {
    if (error instanceof Rollback) {
      return error.result;
    }

    throw error;
  }
}
