import { oc } from "@orpc/contract";
import { z } from "zod";

const userSchema = z.object({
  id: z.bigint(),
  fullName: z.string(),
  email: z.string(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
const authenticated = oc.errors({ UNAUTHORIZED: {} });

export type User = z.infer<typeof userSchema>;

export const authContract = {
  users: oc.output(z.array(userSchema)),
  login: oc
    .input(z.object({ userId: z.bigint().positive() }))
    .output(userSchema)
    .errors({ NOT_FOUND: {} }),
  me: authenticated.output(userSchema),
  logout: authenticated.output(z.object({ ok: z.literal(true) })),
  logoutAll: authenticated.output(z.object({ ok: z.literal(true) })),
};
