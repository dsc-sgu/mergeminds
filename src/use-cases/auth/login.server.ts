import { SESSION_DURATION_SECONDS } from "../../business/auth/session-duration.shared.ts";
import { createSessionToken, hashSessionToken } from "../../business/auth/session-token.server.ts";
import { deleteSession, insertSession } from "../../data/auth/sessions.server.ts";
import { selectUser } from "../../data/auth/users.server.ts";
import { inTransaction, type Db } from "../../modules/postgres/public.server.ts";

export function login(db: Db, userId: bigint, previousToken: string | undefined, now: () => Date) {
  return inTransaction(db, async (tx) => {
    const user = await selectUser(tx, userId);

    if (!user) {
      return null;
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

    return { user, token };
  });
}
