import { afterAll } from "vitest";
import { connect, type Transaction } from "../../src/modules/postgres/public.server.ts";
import { clock } from "./clock";

type DatabaseTestContext = {
  db: Transaction;
  now: () => Date;
};

const baseUrl = () => process.env.TEST_DATABASE_URL ?? "postgres://mm:mm@127.0.0.1:54329/mm";

export async function isolatedDatabase(label: string) {
  const url = new URL(baseUrl());
  const name = `mm_test_${process.pid}_${label}_${crypto.randomUUID().replaceAll("-", "")}`;
  const admin = connect(baseUrl());
  const template = process.env.MM_TEST_TEMPLATE;

  if (!template || !/^mm_template_[0-9a-f]+$/.test(template)) {
    throw new Error("Run via Vitest global setup");
  }

  await admin.pool.query(`CREATE DATABASE "${name}" TEMPLATE "${template}"`);

  url.pathname = `/${name}`;

  const connection = connect(url.toString());

  return {
    ...connection,
    url: url.toString(),
    async close() {
      await connection.pool.end();
      await admin.pool.query(`DROP DATABASE "${name}"`);
      await admin.pool.end();
    },
  };
}

let workerDatabase: ReturnType<typeof isolatedDatabase> | undefined;

afterAll(async () => {
  if (workerDatabase) {
    await (await workerDatabase).close();
  }
});

type DatabaseTest = (context: DatabaseTestContext) => Promise<void>;

export const rollbackReadCommittedTest = (run: DatabaseTest) => rollbackTest(run, "read committed");

export const rollbackRepeatableReadTest = (run: DatabaseTest) =>
  rollbackTest(run, "repeatable read");

async function rollbackTest(
  run: DatabaseTest,
  isolationLevel: "read committed" | "repeatable read",
) {
  const database = await (workerDatabase ??= isolatedDatabase(
    `worker${process.env.VITEST_POOL_ID ?? "0"}`,
  ));
  const rollback = new Error("rollback");

  try {
    await database.db.transaction(
      async (db) => {
        await run({ db, now: clock().now });

        throw rollback;
      },
      { isolationLevel },
    );
  } catch (error) {
    if (error !== rollback) {
      throw error;
    }
  }
}
