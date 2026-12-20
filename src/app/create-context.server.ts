import type { Db } from "../modules/postgres/public.server.ts";
import { createSessionCookie, type CookieAdapter } from "../presentation/auth/cookie.server.ts";
import { resolveSession } from "../use-cases/auth/resolve-session.server.ts";
import { bindUseCases } from "./bind-use-cases.server.ts";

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

  return { ...bindUseCases(db, now), user, sessionCookie };
}
