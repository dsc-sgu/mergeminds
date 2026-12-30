import { eq, sql } from "drizzle-orm";
import { text } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";
import { rollbackReadCommittedTest } from "../../helpers/database";
import { inTransaction, type Transaction } from "../../../src/modules/postgres/public.server.ts";
import type { CreationAudit, UpdateAudit } from "../../../src/data/audit.server.ts";
import { users } from "../../../src/data/auth/schema.server.ts";
import { defineTable } from "../../../src/data/define-table.server.ts";
import { updateVersioned } from "../../../src/data/versioning.server.ts";

const items = defineTable(
  "versioned_items",
  { create: "user", update: "user", versioned: true },
  { name: text().notNull() },
);

async function setupVersionedItem(db: Transaction, now: () => Date) {
  await db.execute(sql`
    CREATE TABLE versioned_items (
      id bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
      version integer NOT NULL DEFAULT 1,
      created_at timestamptz NOT NULL DEFAULT now(),
      created_by bigint REFERENCES users(id),
      updated_at timestamptz,
      updated_by bigint REFERENCES users(id),
      name text NOT NULL
    )
  `);

  const createdAt = now();
  const [user] = await db
    .insert(users)
    .values({
      fullName: "Тестовый преподаватель",
      email: "versioning-test@example.test",
      createdAt,
      updatedAt: createdAt,
    })
    .returning();
  const creation: CreationAudit = { createdAt, createdBy: user.id };
  const [item] = await db
    .insert(items)
    .values({ name: "Запись", ...creation })
    .returning();

  return { user, item, createdAt };
}

describe("updateVersioned", () => {
  it("атомарно увеличивает версию и обновляет аудит при совпадении expectedVersion", () =>
    rollbackReadCommittedTest(async ({ db, now }) => {
      const { user, item, createdAt } = await setupVersionedItem(db, now);
      const update: UpdateAudit = { updatedAt: now(), updatedBy: user.id };

      expect(item.version).toBe(1);

      const updated = await inTransaction(db, (tx) =>
        updateVersioned(tx, items, item.id, 1, { name: "Обновлённая запись", ...update }),
      );

      expect(updated).toEqual({ success: true, value: { version: 2 } });

      const [stored] = await db.select().from(items).where(eq(items.id, item.id));

      expect(stored).toMatchObject({
        name: "Обновлённая запись",
        version: 2,
        createdAt,
        createdBy: user.id,
        updatedAt: update.updatedAt,
        updatedBy: user.id,
      });
    }));

  it("возвращает VERSION_CONFLICT и не меняет запись при устаревшей версии", () =>
    rollbackReadCommittedTest(async ({ db, now }) => {
      const { user, item, createdAt } = await setupVersionedItem(db, now);
      const update: UpdateAudit = { updatedAt: now(), updatedBy: user.id };

      await inTransaction(db, (tx) =>
        updateVersioned(tx, items, item.id, 1, { name: "Актуальная запись", ...update }),
      );

      const conflict = await inTransaction(db, (tx) =>
        updateVersioned(tx, items, item.id, 1, { name: "Устаревшее имя", ...update }),
      );

      expect(conflict).toEqual({ success: false, error: { code: "VERSION_CONFLICT" } });

      const [stored] = await db.select().from(items).where(eq(items.id, item.id));

      expect(stored).toMatchObject({
        name: "Актуальная запись",
        version: 2,
        createdAt,
        createdBy: user.id,
      });
    }));
});
