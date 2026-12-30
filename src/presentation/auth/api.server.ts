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

const os = implement(authContract).$context<AuthContext>();

export const authApi = {
  users: os.users.handler(({ context }) => context.auth.listUsers()),
  login: os.login.handler(async ({ context, input, errors }) => {
    const result = unwrap(
      await context.auth.login(input.userId, context.sessionCookie.token),
      errors,
    );

    context.sessionCookie.set(result.token);

    return result.user;
  }),
  me: os.me.use(requireUser).handler(({ context }) => context.user),
  logout: os.logout.use(requireUser).handler(async ({ context }) => {
    await context.auth.logout(context.sessionCookie.token);
    context.sessionCookie.clear();

    return { ok: true };
  }),
  logoutAll: os.logoutAll.use(requireUser).handler(async ({ context }) => {
    await context.auth.logoutAll(context.user.id);
    context.sessionCookie.clear();

    return { ok: true };
  }),
};
