import { expect, it } from "vitest";
import { isolatedDatabase } from "@tests/helpers/database";
import { listUsers } from "@/use-cases/auth/list-users.server.ts";
import { seedUsers } from "@/use-cases/auth/seed-users.server.ts";

it("повторный seed оставляет существующий аккаунт в другом регистре без изменений", async () => {
  const database = await isolatedDatabase("seed");
  const { db, pool } = database;

  try {
    await pool.query(
      "INSERT INTO users(full_name, email, created_at, updated_at) VALUES ('Анна', 'ANNA@Example.test', now(), now())",
    );
    const [existing] = await listUsers(db);

    await seedUsers(db, new Date());
    await seedUsers(db, new Date());

    expect(await listUsers(db)).toEqual([
      existing,
      expect.objectContaining({ email: "ivan@example.test" }),
    ]);
  } finally {
    await database.close();
  }
});
