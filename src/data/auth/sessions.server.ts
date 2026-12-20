import { and, eq, gt } from "drizzle-orm";
import type { Db } from "../../modules/postgres/public.server.ts";
import { publicUserColumns, sessions, users } from "./schema.server.ts";

export async function selectSessionUser(db: Db, tokenHash: Buffer, now: Date) {
  const [user] = await db
    .select(publicUserColumns)
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, now)));

  return user ?? null;
}

export async function insertSession(db: Db, entry: typeof sessions.$inferInsert) {
  await db.insert(sessions).values(entry);
}

export async function deleteSession(db: Db, tokenHash: Buffer) {
  await db.delete(sessions).where(eq(sessions.tokenHash, tokenHash));
}

export async function deleteUserSessions(db: Db, userId: bigint) {
  await db.delete(sessions).where(eq(sessions.userId, userId));
}
