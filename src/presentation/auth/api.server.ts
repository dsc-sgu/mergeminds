import { implement } from "@orpc/server";
import type { User } from "../../business/auth/user.shared.ts";
import { authContract } from "./contract.shared.ts";
import type { SessionCookie } from "./cookie.server.ts";
import { requireUser } from "./require-user.server.ts";

type AuthContext = {
  user: User | null;
  sessionCookie: SessionCookie;
  auth: {
    listUsers: () => Promise<User[]>;
    login: (
      userId: bigint,
      previousToken: string | undefined,
    ) => Promise<{ user: User; token: string } | null>;
    currentUser: (user: User) => User;
    logout: (token: string | undefined) => Promise<void>;
    logoutAll: (userId: bigint) => Promise<void>;
  };
};

const os = implement(authContract).$context<AuthContext>();

export const authApi = {
  users: os.users.handler(({ context }) => context.auth.listUsers()),
  login: os.login.handler(async ({ context, input, errors }) => {
    const result = await context.auth.login(input.userId, context.sessionCookie.token);

    if (!result) {
      throw errors.NOT_FOUND();
    }

    context.sessionCookie.set(result.token);

    return result.user;
  }),
  me: os.me.use(requireUser).handler(({ context }) => context.auth.currentUser(context.user)),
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
