import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import type { Db } from "../postgres/public.server.ts";
import type { User } from "./contract.shared.ts";
import { sessions, users } from "./schema.server.ts";

const SESSION_COOKIE_NAME = "session";
const SESSION_DURATION_SECONDS = 60 * 60 * 24 * 30;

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

export type CreateAuthContextInput = {
  db: Db;
  now: Date;
  requestUrl: string;
  isProduction: boolean;
  cookies: CookieAdapter;
};

const hashToken = (token: string) => createHash("sha256").update(token).digest();

export function serializeUser(row: typeof users.$inferSelect): User {
  return {
    id: row.id,
    fullName: row.fullName,
    email: row.email,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function createSessionCookie(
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

async function resolveUser(db: Db, token: string | undefined, now: Date): Promise<User | null> {
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) {
    return null;
  }

  const [row] = await db
    .select({ user: users })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, hashToken(token)), gt(sessions.expiresAt, now)));

  return row ? serializeUser(row.user) : null;
}

export async function createAuthContext(input: CreateAuthContextInput) {
  const sessionCookie = createSessionCookie(input.cookies, {
    requestUrl: input.requestUrl,
    isProduction: input.isProduction,
  });
  const user = await resolveUser(input.db, sessionCookie.token, input.now);

  return { user, sessionCookie };
}

export async function replaceSession(
  db: Db,
  userId: bigint,
  previousToken: string | undefined,
  now: Date,
): Promise<string> {
  const token = randomBytes(32).toString("base64url");

  if (previousToken) {
    await db.delete(sessions).where(eq(sessions.tokenHash, hashToken(previousToken)));
  }

  await db.insert(sessions).values({
    tokenHash: hashToken(token),
    userId,
    createdAt: now,
    expiresAt: new Date(now.getTime() + SESSION_DURATION_SECONDS * 1000),
  });

  return token;
}

export async function deleteSessionByToken(db: Db, token: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token)));
}

export async function deleteUserSessions(db: Db, userId: bigint): Promise<void> {
  await db.delete(sessions).where(eq(sessions.userId, userId));
}
