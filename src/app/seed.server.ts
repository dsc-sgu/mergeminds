import { getDatabase } from "./database.server.ts";
import { seedUsers } from "../use-cases/auth/seed-users.server.ts";

export async function seedDatabase() {
  const { db, pool } = getDatabase();

  try {
    await seedUsers(db, new Date());
  } finally {
    await pool.end();
  }
}
