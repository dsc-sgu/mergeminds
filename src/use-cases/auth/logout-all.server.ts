import { deleteUserSessions } from "@/data/auth/sessions.server.ts";
import { inTransaction } from "@/use-cases/support/transaction.server.ts";
import type { Db } from "@/modules/postgres/public.server.ts";

export function logoutAll(db: Db, userId: bigint) {
  return inTransaction(db, (tx) => deleteUserSessions(tx, userId));
}
