import { and, or, isNull, isNotNull } from "drizzle-orm";
import {
  bigint,
  integer,
  timestamp,
  pgTable,
  check,
  type AnyPgColumnBuilder,
  type PgBuildExtraConfigColumns,
  type PgTableExtraConfigValue,
} from "drizzle-orm/pg-core";
import { users } from "./auth/schema.server.ts";
import { identity } from "./identity.server.ts";

type Actor = "system" | "user";
type TableOptions = {
  create: Actor;
  update?: Actor;
  softDelete?: Actor;
  versioned?: boolean;
};

function buildColumns({ create, update, softDelete, versioned }: TableOptions) {
  return {
    id: identity(),
    ...(versioned && { version: integer().notNull().default(1) }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    ...(create === "user" && {
      createdBy: bigint("created_by", { mode: "bigint" }).references(() => users.id),
    }),
    ...(update && { updatedAt: timestamp("updated_at", { withTimezone: true }) }),
    ...(update === "user" && {
      updatedBy: bigint("updated_by", { mode: "bigint" }).references(() => users.id),
    }),
    ...(softDelete && { deletedAt: timestamp("deleted_at", { withTimezone: true }) }),
    ...(softDelete === "user" && {
      deletedBy: bigint("deleted_by", { mode: "bigint" }).references(() => users.id),
    }),
  };
}

type Columns = Required<ReturnType<typeof buildColumns>>;
type CommonKeys<T extends TableOptions> =
  | "id"
  | (T["versioned"] extends true ? "version" : never)
  | "createdAt"
  | (T["create"] extends "user" ? "createdBy" : never)
  | (T["update"] extends Actor ? "updatedAt" : never)
  | (T["update"] extends "user" ? "updatedBy" : never)
  | (T["softDelete"] extends Actor ? "deletedAt" : never)
  | (T["softDelete"] extends "user" ? "deletedBy" : never);

function commonColumns<T extends TableOptions>(options: T) {
  return buildColumns(options) as Pick<Columns, CommonKeys<T>>;
}

export function defineTable<
  Name extends string,
  A extends TableOptions,
  C extends Record<string, AnyPgColumnBuilder>,
>(
  name: Name,
  options: A,
  columns: C & Record<Extract<keyof C, keyof Columns>, never>,
  extra?: (
    t: PgBuildExtraConfigColumns<ReturnType<typeof commonColumns<A>> & C>,
  ) => PgTableExtraConfigValue[],
) {
  return pgTable(name, { ...commonColumns(options), ...columns }, (t) => {
    const constraints = [...(extra?.(t) ?? [])];

    if (options.softDelete === "user") {
      constraints.push(
        check(
          name + "_deletion",
          or(
            and(isNull(t.deletedAt), isNull(t.deletedBy)),
            and(isNotNull(t.deletedAt), isNotNull(t.deletedBy)),
          )!,
        ),
      );
    }

    return constraints;
  });
}
