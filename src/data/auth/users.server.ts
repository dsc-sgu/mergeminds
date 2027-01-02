import { eq } from "drizzle-orm";
import type { Db } from "@/modules/postgres/public.server.ts";
import { publicUserColumns, users } from "./schema.server.ts";

export function selectUsers(db: Db) {
  return db.select(publicUserColumns).from(users).orderBy(users.id);
}

export async function selectUser(db: Db, id: bigint) {
  const [user] = await db.select(publicUserColumns).from(users).where(eq(users.id, id));

  return user ?? null;
}

export async function insertUsers(db: Db, entries: (typeof users.$inferInsert)[]) {
  await db.insert(users).values(entries).onConflictDoNothing({ target: users.email });
}

export async function selectUserByEmail(db: Db, email: string) {
  const [user] = await db.select(publicUserColumns).from(users).where(eq(users.email, email));

  return user ?? null;
}
