import { getDatabase } from "./database.server.ts";

// Инфраструктурный health check, не предметная операция.
export function checkDatabaseReadiness() {
  return getDatabase().ping();
}
