const SESSION_COOKIE_NAME = "session";

export const SESSION_DURATION_SECONDS = 60 * 60 * 24 * 30;

export type CookieAttributes = {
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

export type SessionCookie = {
  token: string | undefined;
  set: (token: string) => void;
  clear: () => void;
};

export function createSessionCookie(
  adapter: CookieAdapter,
  options: { requestUrl: string; isProduction: boolean },
): SessionCookie {
  const baseAttributes = {
    path: "/" as const,
    httpOnly: true as const,
    sameSite: "lax" as const,
    secure: options.isProduction || new URL(options.requestUrl).protocol === "https:",
  };

  return {
    token: adapter.getCookie(SESSION_COOKIE_NAME),
    set: (token) => {
      adapter.setCookie(SESSION_COOKIE_NAME, token, {
        ...baseAttributes,
        maxAge: SESSION_DURATION_SECONDS,
      });
    },
    clear: () => {
      adapter.setCookie(SESSION_COOKIE_NAME, "", {
        ...baseAttributes,
        maxAge: 0,
      });
    },
  };
}
