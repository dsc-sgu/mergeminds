import { implement, ORPCError, os as orpc } from "@orpc/server";
import { eq } from "drizzle-orm";
import { inTransaction, type Db } from "../postgres/public.server.ts";
import { authContract, type User } from "./contract.shared.ts";
import { publicUserColumns, users } from "./schema.server.ts";
import {
  deleteSessionByToken,
  deleteUserSessions,
  replaceSession,
  type SessionCookie,
} from "./session.server.ts";

type AuthContext = {
  db: Db;
  now: () => Date;
  user: User | null;
  sessionCookie: SessionCookie;
};

export const requireUser = orpc
  .$context<{ user: User | null }>()
  .middleware(({ context, next }) => {
    if (!context.user) {
      throw new ORPCError("UNAUTHORIZED");
    }

    return next({ context: { user: context.user } });
  });

export async function seedUsers(db: Db, now: Date) {
  await db
    .insert(users)
    .values([
      { fullName: "Анна Иванова", email: "anna@example.test", createdAt: now, updatedAt: now },
      { fullName: "Иван Петров", email: "ivan@example.test", createdAt: now, updatedAt: now },
    ])
    .onConflictDoNothing({ target: users.email });
}

const os = implement(authContract).$context<AuthContext>();

export const authApi = {
  users: os.users.handler(({ context }) =>
    context.db.select(publicUserColumns).from(users).orderBy(users.id),
  ),
  login: os.login.handler(async ({ context, input, errors }) => {
    const { user, token } = await inTransaction(context.db, async (db) => {
      const [user] = await db
        .select(publicUserColumns)
        .from(users)
        .where(eq(users.id, input.userId));

      if (!user) {
        throw errors.NOT_FOUND();
      }

      const createdToken = await replaceSession(
        db,
        user.id,
        context.sessionCookie.token,
        context.now(),
      );

      return { user, token: createdToken };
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
