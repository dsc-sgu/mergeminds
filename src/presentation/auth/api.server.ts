import { unwrap } from "@/modules/result/public.shared.ts";
import type { UseCases } from "@/app/bind-use-cases.server.ts";
import { implement } from "@orpc/server";
import type { User } from "@/domain/auth/user.shared.ts";
import { authContract } from "./contract.shared.ts";
import type { SessionCookie } from "./cookie.server.ts";
import { requireUser } from "./require-user.server.ts";

type AuthContext = Pick<UseCases, "auth"> & {
  user: User | null;
  sessionCookie: SessionCookie;
};

const publicProcedure = implement(authContract).$context<AuthContext>();
const protectedProcedure = publicProcedure.use(requireUser);

export const authApi = {
  users: publicProcedure.users.handler(({ context }) => context.auth.listUsers()),
  login: publicProcedure.login.handler(async ({ context, input, errors }) => {
    const result = unwrap(
      await context.auth.login(input.userId, context.sessionCookie.token),
      errors,
    );

    context.sessionCookie.set(result.token);

    return result.user;
  }),
  me: protectedProcedure.me.handler(({ context }) => context.user),
  logout: protectedProcedure.logout.handler(async ({ context }) => {
    await context.auth.logout(context.sessionCookie.token);
    context.sessionCookie.clear();

    return { ok: true };
  }),
  logoutAll: protectedProcedure.logoutAll.handler(async ({ context }) => {
    await context.auth.logoutAll(context.user.id);
    context.sessionCookie.clear();

    return { ok: true };
  }),
};
