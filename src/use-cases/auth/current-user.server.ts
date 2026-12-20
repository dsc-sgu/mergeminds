import type { User } from "../../business/auth/user.shared.ts";

export function currentUser(user: User) {
  return user;
}
