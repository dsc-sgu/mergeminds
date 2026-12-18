import { implement } from "@orpc/server";
import { inTransaction, type Db } from "../postgres/public.server.ts";
import { authContract, type User } from "./contract.shared.ts";
import { requireUser } from "./require-user.server.ts";
import type { SessionCookie } from "./session-cookie.server.ts";
import { deleteSessionByToken, deleteUserSessions, replaceSession } from "./sessions.server.ts";
import { findUserById, listUsers } from "./users.server.ts";

type AuthContext = {
  db: Db;
  now: () => Date;
  user: User | null;
  sessionCookie: SessionCookie;
};

const os = implement(authContract).$context<AuthContext>();

export const authApi = {
  users: os.users.handler(({ context }) => listUsers(context.db)),
  login: os.login.handler(async ({ context, input, errors }) => {
    const { user, token } = await inTransaction(context.db, async (db) => {
      const found = await findUserById(db, input.userId);

      if (!found) {
        throw errors.NOT_FOUND();
      }

      const createdToken = await replaceSession(
        db,
        found.id,
        context.sessionCookie.token,
        context.now(),
      );

      return { user: found, token: createdToken };
    });

    context.sessionCookie.set(token);

    return user;
  }),
  me: os.me.use(requireUser).handler(({ context }) => context.user),
  logout: os.logout.use(requireUser).handler(async ({ context }) => {
    await inTransaction(context.db, async (db) => {
      if (context.sessionCookie.token) {
        await deleteSessionByToken(db, context.sessionCookie.token);
      }
    });

    context.sessionCookie.clear();

    return { ok: true };
  }),
  logoutAll: os.logoutAll.use(requireUser).handler(async ({ context }) => {
    await inTransaction(context.db, async (db) => {
      await deleteUserSessions(db, context.user.id);
    });

    context.sessionCookie.clear();

    return { ok: true };
  }),
};
