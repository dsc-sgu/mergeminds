import type { User } from "../../domain/auth/user.shared.ts";
import { selectUsers } from "../../data/auth/users.server.ts";
import type { Db } from "../../modules/postgres/public.server.ts";

export function listUsers(db: Db): Promise<User[]> {
  return selectUsers(db);
}
