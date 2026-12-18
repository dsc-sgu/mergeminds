import type { Db } from "../postgres/public.server.ts";
import { createSessionCookie, type CookieAdapter } from "./session-cookie.server.ts";
import { resolveUser } from "./sessions.server.ts";

export type CreateAuthContextInput = {
  db: Db;
  now: Date;
  requestUrl: string;
  isProduction: boolean;
  cookies: CookieAdapter;
};

export async function createAuthContext(input: CreateAuthContextInput) {
  const sessionCookie = createSessionCookie(input.cookies, {
    requestUrl: input.requestUrl,
    isProduction: input.isProduction,
  });
  const user = await resolveUser(input.db, sessionCookie.token, input.now);

  return { user, sessionCookie };
}
