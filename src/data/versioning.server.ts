import { err, ok, type Result } from "../modules/result/public.shared.ts";
import { and, eq, type ColumnType } from "drizzle-orm";
import type { PgColumn, PgColumnBaseConfig, PgTable, PgUpdateSetSource } from "drizzle-orm/pg-core";
import type { Transaction } from "../modules/postgres/public.server.ts";

export type VersionedUpdateResult = Result<{ version: number }, { code: "VERSION_CONFLICT" }>;

type TypedPgColumn<TData> = PgColumn<
  ColumnType,
  Omit<PgColumnBaseConfig, "data" | "notNull"> & { data: TData; notNull: true }
>;

type VersionedTable = PgTable & {
  id: TypedPgColumn<bigint>;
  version: TypedPgColumn<number>;
};

type VersionedPatch<TTable extends VersionedTable> = Omit<
  PgUpdateSetSource<TTable>,
  "id" | "version" | "createdAt" | "createdBy"
> & {
  id?: never;
  version?: never;
  createdAt?: never;
  createdBy?: never;
};

/**
 * Атомарно обновляет строку версионируемой таблицы по `id` и `expectedVersion`.
 * Вызывать внутри транзакции после блокировки строки (`FOR UPDATE`), проверки её существования и прав.
 */
export async function updateVersioned<TTable extends VersionedTable>(
  tx: Transaction,
  table: TTable,
  id: bigint,
  expectedVersion: number,
  patch: VersionedPatch<TTable>,
): Promise<VersionedUpdateResult> {
  const [saved] = await tx
    .update(table)
    .set({ ...patch, version: expectedVersion + 1 } as PgUpdateSetSource<TTable>)
    .where(and(eq(table.id, id), eq(table.version, expectedVersion)))
    .returning({ version: table.version });

  if (!saved || saved.version === null) {
    return err({ code: "VERSION_CONFLICT" });
  }

  return ok({ version: saved.version });
}
