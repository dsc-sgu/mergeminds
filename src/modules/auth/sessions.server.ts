import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import type { Db } from "../postgres/public.server.ts";
import type { User } from "./contract.shared.ts";
import { sessions, users } from "./schema.server.ts";
import { SESSION_DURATION_SECONDS } from "./session-cookie.server.ts";
import { serializeUser } from "./users.server.ts";

const hashToken = (token: string) => createHash("sha256").update(token).digest();

export async function resolveUser(
  db: Db,
  token: string | undefined,
  now: Date,
): Promise<User | null> {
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
