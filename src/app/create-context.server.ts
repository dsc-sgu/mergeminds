import { courseActions } from "../use-cases/courses/courses.server.ts";
import type { Db } from "../modules/postgres/public.server.ts";
import { createSessionCookie, type CookieAdapter } from "../presentation/auth/cookie.server.ts";
import { listUsers } from "../use-cases/auth/list-users.server.ts";
import { login } from "../use-cases/auth/login.server.ts";
import { logout } from "../use-cases/auth/logout.server.ts";
import { logoutAll } from "../use-cases/auth/logout-all.server.ts";
import { resolveSession } from "../use-cases/auth/resolve-session.server.ts";
// plop:imports

type Dependencies = {
  db: Db;
  now: () => Date;
  requestUrl: string;
  isProduction: boolean;
  cookies: CookieAdapter;
};

export async function createContext({ db, now, requestUrl, isProduction, cookies }: Dependencies) {
  const sessionCookie = createSessionCookie(cookies, { requestUrl, isProduction });
  const user = await resolveSession(db, sessionCookie.token, now());

  return {
    user,
    courses: courseActions(db, now),
    sessionCookie,
    auth: {
      listUsers: () => listUsers(db),
      login: (userId: bigint, token: string | undefined) => login(db, userId, token, now),
      logout: (token: string | undefined) => logout(db, token),
      logoutAll: (userId: bigint) => logoutAll(db, userId),
    },
    // plop:actions
  };
}
