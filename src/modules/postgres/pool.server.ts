import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { createLogger, type Logger } from "../logging/public.server.ts";

export function connect(url: string, logger: Logger = createLogger()) {
  const pool = new Pool({ connectionString: url, connectionTimeoutMillis: 5000 });

  pool.on("error", (error) => {
    logger.error(
      { err: error, event: "postgres.idle_connection_error" },
      "Ошибка простаивающего соединения Postgres",
    );
  });

  const db = drizzle({ client: pool });
  const ping = async () => {
    await pool.query("SELECT 1");
  };

  return { pool, db, ping };
}

export type Database = ReturnType<typeof connect>["db"];
export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
export type Db = Database | Transaction;
