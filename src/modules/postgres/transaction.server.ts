import { os } from "@orpc/server";
import type { Db, Transaction } from "./pool.server.ts";

export function inTransaction<T>(db: Db, run: (tx: Transaction) => Promise<T>): Promise<T> {
  return db.transaction(run, { isolationLevel: "read committed" });
}

export const transaction = os
  .$context<{ db: Db }>()
  .middleware(({ context, next }) =>
    inTransaction(context.db, async (db) => await next({ context: { db } })),
  );
