import type { Db } from "../postgres/public.server.ts";
import { users } from "./schema.server.ts";

export async function seedUsers(db: Db, now: Date) {
  await db
    .insert(users)
    .values([
      { fullName: "Анна Иванова", email: "anna@example.test", createdAt: now, updatedAt: now },
      { fullName: "Иван Петров", email: "ivan@example.test", createdAt: now, updatedAt: now },
    ])
    .onConflictDoNothing({ target: users.email });
}
