import { hashSessionToken } from "../../modules/session-token/public.server.ts";
import { deleteSession } from "../../data/auth/sessions.server.ts";
import { inTransaction, type Db } from "../../modules/postgres/public.server.ts";

export function logout(db: Db, token: string | undefined) {
  return inTransaction(db, async (tx) => {
    if (token) {
      await deleteSession(tx, hashSessionToken(token));
    }
  });
}
