import { migrate } from "drizzle-orm/node-postgres/migrator";
import { readConfig } from "../src/modules/config/public.server.ts";
import { createLogger } from "../src/modules/logging/public.server.ts";
import { connect } from "../src/modules/postgres/public.server.ts";

const config = readConfig();
const logger = createLogger(config.LOG_LEVEL);
const { db, pool } = connect(config.DATABASE_URL, logger);

try {
  await migrate(db, { migrationsFolder: "migrations" });
} finally {
  await pool.end();
}
