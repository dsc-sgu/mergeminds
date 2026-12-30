import type { Result, ResultError } from "@/domain/result.shared.ts";
import {
  inTransaction,
  type Db,
  type Transaction,
  type TransactionOptions,
} from "@/modules/postgres/public.server.ts";

export async function inResultTransaction<R extends Result<unknown, ResultError>>(
  db: Db,
  run: (tx: Transaction) => Promise<R>,
  options?: TransactionOptions,
): Promise<R> {
  // Только этот вызов может перехватить свой сигнал отката.
  class Rollback extends Error {
    readonly result: R;

    constructor(result: R) {
      super();
      this.result = result;
    }
  }

  try {
    return await inTransaction(
      db,
      async (tx) => {
        const result = await run(tx);

        if (!result.success) {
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
