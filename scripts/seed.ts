import { seedUsers } from "../src/use-cases/auth/seed-users.server.ts";
import { readConfig } from "../src/modules/config/public.server.ts";
import { createLogger } from "../src/modules/logging/public.server.ts";
import { connect } from "../src/modules/postgres/public.server.ts";

const config = readConfig();
const logger = createLogger(config.LOG_LEVEL);
const { db, pool } = connect(config.DATABASE_URL, logger);

try {
  await seedUsers(db, new Date());
} finally {
  await pool.end();
}
