import { err, ok, type Result } from "@/domain/result.shared.ts";
import type { User } from "@/domain/auth/user.shared.ts";
import { SESSION_DURATION_SECONDS } from "@/domain/auth/session-duration.shared.ts";
import { createSessionToken, hashSessionToken } from "@/modules/session-token/public.server.ts";
import { deleteSession, insertSession } from "@/data/auth/sessions.server.ts";
import { selectUser } from "@/data/auth/users.server.ts";
import { inResultTransaction } from "@/use-cases/support/result-transaction.server.ts";
import type { Db } from "@/modules/postgres/public.server.ts";

export function login(
  db: Db,
  userId: bigint,
  previousToken: string | undefined,
  now: () => Date,
): Promise<Result<{ user: User; token: string }, { code: "NOT_FOUND" }>> {
  return inResultTransaction(db, async (tx) => {
    const user = await selectUser(tx, userId);

    if (!user) {
      return err({ code: "NOT_FOUND" });
    }

    const createdAt = now();
    const token = createSessionToken();

    if (previousToken) {
      await deleteSession(tx, hashSessionToken(previousToken));
    }

    await insertSession(tx, {
      tokenHash: hashSessionToken(token),
      userId: user.id,
      createdAt,
      expiresAt: new Date(createdAt.getTime() + SESSION_DURATION_SECONDS * 1000),
    });

    return ok({ user, token });
  });
}
