import { checkReadiness } from "../use-cases/health/check-readiness.server.ts";
import { getDatabase } from "./database.server.ts";

export function checkDatabaseReadiness() {
  return checkReadiness(getDatabase().ping);
}
