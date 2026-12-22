import { spawnSync } from "node:child_process";
import { connect } from "../src/modules/postgres/public.server.ts";

const [suite, ...args] = process.argv.slice(2);

function run() {
  const result = spawnSync("stryker", ["run", "stryker.playwright.config.js", ...args], {
    env: {
      ...process.env,
      MUTATION_SUITE: suite,
      MUTATION_GREP: process.env.MUTATION_GREP || ".*",
      PLAYWRIGHT_PRODUCTION: "false",
    },
    stdio: "inherit",
  });

  if (result.error) {
    throw result.error;
  }

  process.exitCode = result.status ?? 1;
}

async function runE2E() {
  if (!process.env.TEST_DATABASE_URL) {
    throw new Error("Задайте TEST_DATABASE_URL для мутационного тестирования");
  }

  const url = new URL(process.env.TEST_DATABASE_URL);
  const { pool } = connect(url.href);
  const name = "mm_test_" + crypto.randomUUID().replaceAll("-", "");

  try {
    await pool.query(`CREATE DATABASE "${name}"`);
    url.pathname = "/" + name;
    process.env.DATABASE_URL = url.href;

    try {
      await import("./migrate.ts");
      await import("./seed.ts");
      run();
    } finally {
      await pool.query(`DROP DATABASE "${name}" WITH (FORCE)`);
    }
  } finally {
    await pool.end();
  }
}

if (suite === "e2e") {
  await runE2E();
} else if (suite === "browser") {
  run();
} else {
  throw new Error("Ожидается browser или e2e");
}
