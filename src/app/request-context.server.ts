import { getCookie, setCookie } from "@tanstack/react-start/server";
import { createAuthContext } from "../modules/auth/public.server.ts";
import { getDatabase } from "./database.server.ts";

export async function createRequestContext(request: Request) {
  const { db } = getDatabase();
  const now = () => new Date();
  const auth = await createAuthContext({
    db,
    now: now(),
    requestUrl: request.url,
    isProduction: process.env.NODE_ENV === "production",
    cookies: { getCookie, setCookie },
  });

  return { db, now, ...auth };
}

export type RequestContext = Awaited<ReturnType<typeof createRequestContext>>;
