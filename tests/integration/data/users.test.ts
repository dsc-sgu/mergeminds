import { expect, it, vi } from "vitest";
import { insertUsers, selectUserByEmail } from "@/data/auth/users.server.ts";
import { users } from "@/data/auth/schema.server.ts";
import { isolatedDatabase, rollbackTest } from "@tests/helpers/database";

function account(email: string) {
  const now = new Date();

  return { fullName: "Иван", email, createdAt: now, updatedAt: now };
}

it("PostgreSQL запрещает повторный email в другом регистре", async () => {
  await rollbackTest("read committed", async ({ db }) => {
    await db.insert(users).values(account("Ivan@example.test"));

    await expect(db.insert(users).values(account("ivan@EXAMPLE.test"))).rejects.toMatchObject({
      cause: { code: "23505", constraint: "users_email_key" },
    });
  });
});

it("поиск сравнивает полный email без учёта регистра и сохраняет исходное написание", () =>
  rollbackTest("read committed", async ({ db }) => {
    const entry = account("Ivan@example.test");
    const [, { id }] = await db
      .insert(users)
      .values([account("ivan2@example.test"), entry])
      .returning({ id: users.id });

    expect(await selectUserByEmail(db, "iVAN@Example.TEST")).toEqual({ ...entry, id });
    expect(await selectUserByEmail(db, "ivan%@example.test")).toBeNull();
    expect(await selectUserByEmail(db, "unknown@example.test")).toBeNull();
  }));

it("вторая вставка ждёт коммита первой и получает конфликт email", async () => {
  const database = await isolatedDatabase("race");
  const { pool, db } = database;
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    await client.query(
      "INSERT INTO users(full_name, email, created_at, updated_at) VALUES ('Иван', 'Ivan@example.test', now(), now())",
    );
    const pending = db.insert(users).values(account("ivan@EXAMPLE.test")).execute();
    const result = Promise.allSettled([pending]);

    await vi.waitFor(
      async () => {
        const { rows } = await pool.query(
          "SELECT 1 FROM pg_stat_activity WHERE datname = current_database() AND cardinality(pg_blocking_pids(pid)) > 0",
        );

        expect(rows).toHaveLength(1);
      },
      { timeout: 2500 },
    );
    await client.query("COMMIT");

    expect(await result).toMatchObject([
      {
        status: "rejected",
        reason: { cause: { code: "23505", constraint: "users_email_key" } },
      },
    ]);
  } finally {
    client.release(true);
    await database.close();
  }
});

it("вставка пользователей не скрывает конфликт Keycloak", () =>
  rollbackTest("read committed", async ({ db }) => {
    await insertUsers(db, [{ ...account("one@example.test"), keycloakSubject: "same" }]);

    await expect(
      insertUsers(db, [{ ...account("two@example.test"), keycloakSubject: "same" }]),
    ).rejects.toMatchObject({
      cause: { code: "23505", constraint: "users_keycloak_subject_key" },
    });
  }));
