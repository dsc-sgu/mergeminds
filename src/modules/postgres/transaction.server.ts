import type { Db, Transaction } from "./pool.server.ts";

export function inTransaction<T>(db: Db, run: (tx: Transaction) => Promise<T>): Promise<T> {
  return db.transaction(run, { isolationLevel: "read committed" });
}
