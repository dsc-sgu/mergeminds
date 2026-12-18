import { readConfig } from "../modules/config/public.server.ts";
import { createLogger } from "../modules/logging/public.server.ts";
import { connect } from "../modules/postgres/public.server.ts";

declare global {
  var mergeMindsDatabase:
    | (ReturnType<typeof connect> & { logger: ReturnType<typeof createLogger> })
    | undefined;
}

export function getDatabase() {
  if (!globalThis.mergeMindsDatabase) {
    const config = readConfig();
    const logger = createLogger(config.LOG_LEVEL);

    globalThis.mergeMindsDatabase = { ...connect(config.DATABASE_URL, logger), logger };
  }

  return globalThis.mergeMindsDatabase;
}
