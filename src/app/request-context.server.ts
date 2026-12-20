import { getCookie, setCookie } from "@tanstack/react-start/server";
import { createContext } from "./create-context.server.ts";
import { getDatabase } from "./database.server.ts";

export function createRequestContext(request: Request) {
  return createContext({
    db: getDatabase().db,
    now: () => new Date(),
    requestUrl: request.url,
    isProduction: process.env.NODE_ENV === "production",
    cookies: { getCookie, setCookie },
  });
}

export type RequestContext = Awaited<ReturnType<typeof createRequestContext>>;
