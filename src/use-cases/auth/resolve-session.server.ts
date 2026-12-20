import { hashSessionToken, isSessionToken } from "../../modules/session-token/public.server.ts";
import { selectSessionUser } from "../../data/auth/sessions.server.ts";
import type { Db } from "../../modules/postgres/public.server.ts";

export async function resolveSession(db: Db, token: string | undefined, now: Date) {
  if (!token || !isSessionToken(token)) {
    return null;
  }

  return selectSessionUser(db, hashSessionToken(token), now);
}
