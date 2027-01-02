import { expect, it } from "vitest";
import { rollbackTest } from "@tests/helpers/database";
import { listUsers } from "@/use-cases/auth/list-users.server.ts";
import { seedUsers } from "@/use-cases/auth/seed-users.server.ts";

it("повторный seed оставляет существующий аккаунт в другом регистре без изменений", () =>
  rollbackTest("read committed", async ({ db, now }) => {
    await seedUsers(db, now());
    await db.execute(
      "UPDATE users SET email = 'ANNA@Example.test', full_name = 'Анна' WHERE email = 'anna@example.test'",
    );
    const existing = await listUsers(db);

    expect(existing).toMatchObject([
      { email: "ANNA@Example.test" },
      { email: "ivan@example.test" },
    ]);

    await seedUsers(db, new Date(now().getTime() + 1000));

    expect(await listUsers(db)).toEqual(existing);
  }));
