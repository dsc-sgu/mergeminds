import { selectUsers } from "../../data/auth/users.server.ts";
import type { Db } from "../../modules/postgres/public.server.ts";

export function listUsers(db: Db) {
  return selectUsers(db);
}
