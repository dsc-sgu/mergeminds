import { pgTable, bigint, timestamp, text, index, customType } from "drizzle-orm/pg-core";
import { identity } from "../identity.server.ts";

const citext = customType<{ data: string }>({ dataType: () => "citext" });
const bytea = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => "bytea" });

export const users = pgTable("users", {
  id: identity(),
  fullName: text("full_name").notNull(),
  email: citext().notNull().unique(),
  keycloakSubject: text("keycloak_subject").unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
});

export const publicUserColumns = {
  id: users.id,
  fullName: users.fullName,
  email: users.email,
  createdAt: users.createdAt,
  updatedAt: users.updatedAt,
};
export const sessions = pgTable(
  "sessions",
  {
    tokenHash: bytea("token_hash").primaryKey(),
    userId: bigint("user_id", { mode: "bigint" })
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (table) => [index("sessions_user_id_idx").on(table.userId)],
);
