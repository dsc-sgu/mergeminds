import { eq } from "drizzle-orm";
import type { Db } from "../postgres/public.server.ts";
import type { User } from "./contract.shared.ts";
import { users } from "./schema.server.ts";

export function serializeUser(row: typeof users.$inferSelect): User {
  return {
    id: row.id,
    fullName: row.fullName,
    email: row.email,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listUsers(db: Db): Promise<User[]> {
  const rows = await db.select().from(users).orderBy(users.id);

  return rows.map(serializeUser);
}

export async function findUserById(db: Db, id: bigint): Promise<User | null> {
  const [row] = await db.select().from(users).where(eq(users.id, id));

  return row ? serializeUser(row) : null;
}
