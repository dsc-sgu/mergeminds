import { ORPCError, os } from "@orpc/server";
import type { User } from "../../domain/auth/user.shared.ts";

export const requireUser = os.$context<{ user: User | null }>().middleware(({ context, next }) => {
  if (!context.user) {
    throw new ORPCError("UNAUTHORIZED");
  }

  return next({ context: { user: context.user } });
});
