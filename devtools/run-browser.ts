import { spawnSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { Pool } from "pg";
import { isDevDatabase } from "./safety.ts";

const url = new URL(process.env.TEST_DATABASE_URL ?? "postgres://mm:mm@127.0.0.1:54329/mm");

if (!isDevDatabase(url.href) || url.pathname !== "/mm") {
  throw new Error("Для DevTools E2E требуется локальный PostgreSQL на 127.0.0.1:54329");
}

const pool = new Pool({ connectionString: url.href });
const name = "mm_devtools_" + randomUUID().replaceAll("-", "");
const admin = await pool.connect();

try {
  await admin.query(`CREATE DATABASE "${name}"`);
  url.pathname = "/" + name;

  try {
    const env = {
      ...process.env,
      DATABASE_URL: url.href,
      MM_DEVTOOLS_TOKEN: randomBytes(32).toString("hex"),
    };

    for (const args of [
      ["scripts/migrate.ts"],
      ["scripts/seed.ts"],
      [
        "node_modules/@playwright/test/cli.js",
        "test",
        "-c",
        "devtools/playwright.config.ts",
        ...process.argv.slice(2),
      ],
    ]) {
      const result = spawnSync(process.execPath, args, { env, stdio: "inherit" });

      if (result.error) {
        throw result.error;
      }

      if (result.status !== 0) {
        process.exitCode = result.status ?? 1;

        break;
      }
    }
  } finally {
    await admin.query(`DROP DATABASE "${name}" WITH (FORCE)`);
  }
} finally {
  admin.release();
  await pool.end();
}
