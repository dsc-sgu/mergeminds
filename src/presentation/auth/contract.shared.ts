import { oc } from "@orpc/contract";
import { z } from "zod";
import type { User } from "../../domain/auth/user.shared.ts";
import { id } from "../../domain/id.shared.ts";

const userSchema = z.object({
  id,
  fullName: z.string(),
  email: z.string(),
  createdAt: z.date(),
  updatedAt: z.date(),
}) satisfies z.ZodType<User>;
const authenticated = oc.errors({ UNAUTHORIZED: {} });

export const authContract = {
  users: oc.output(z.array(userSchema)),
  login: oc
    .input(z.object({ userId: id }))
    .output(userSchema)
    .errors({ NOT_FOUND: {} }),
  me: authenticated.output(userSchema),
  logout: authenticated.output(z.object({ ok: z.literal(true) })),
  logoutAll: authenticated.output(z.object({ ok: z.literal(true) })),
};
