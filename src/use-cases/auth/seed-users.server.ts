import { insertUsers } from "../../data/auth/users.server.ts";
import type { Db } from "../../modules/postgres/public.server.ts";

export function seedUsers(db: Db, now: Date) {
  return insertUsers(db, [
    { fullName: "Анна Иванова", email: "anna@example.test", createdAt: now, updatedAt: now },
    { fullName: "Иван Петров", email: "ivan@example.test", createdAt: now, updatedAt: now },
  ]);
}
