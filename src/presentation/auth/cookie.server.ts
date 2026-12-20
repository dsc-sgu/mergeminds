import { SESSION_DURATION_SECONDS } from "../../business/auth/session-duration.shared.ts";

type CookieAttributes = {
  path: "/";
  httpOnly: true;
  sameSite: "lax";
  maxAge: number;
  secure: boolean;
};

export type CookieAdapter = {
  getCookie: (name: string) => string | undefined;
  setCookie: (name: string, value: string, attributes: CookieAttributes) => void;
};

export function createSessionCookie(
  adapter: CookieAdapter,
  options: { requestUrl: string; isProduction: boolean },
) {
  const name = "session";
  const baseAttributes = {
    path: "/" as const,
    httpOnly: true as const,
    sameSite: "lax" as const,
    secure: options.isProduction || new URL(options.requestUrl).protocol === "https:",
  };

  return {
    token: adapter.getCookie(name),
    set: (token: string) => {
      adapter.setCookie(name, token, { ...baseAttributes, maxAge: SESSION_DURATION_SECONDS });
    },
    clear: () => {
      adapter.setCookie(name, "", { ...baseAttributes, maxAge: 0 });
    },
  };
}

export type SessionCookie = ReturnType<typeof createSessionCookie>;
