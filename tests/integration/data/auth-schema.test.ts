import { expect, it } from "vitest";
import { sessions, users } from "@/data/auth/schema.server.ts";
import { rollbackTest } from "@tests/helpers/database";

it("типы email и хеша токена в Drizzle совпадают с типами после миграции", () =>
  rollbackTest("read committed", async ({ db }) => {
    const result = await db.execute(`
      SELECT table_name, column_name, udt_name
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND (table_name, column_name) IN (('users', 'email'), ('sessions', 'token_hash'))
      ORDER BY table_name
    `);

    expect(result).toMatchObject({
      rows: [
        {
          table_name: "sessions",
          column_name: "token_hash",
          udt_name: sessions.tokenHash.getSQLType(),
        },
        { table_name: "users", column_name: "email", udt_name: users.email.getSQLType() },
      ],
    });
  }));
