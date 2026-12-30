import { assert, expect, it } from "vitest";
import { rollbackTest } from "../../helpers/database.ts";
import { err } from "../../../src/domain/result.shared.ts";
import { SESSION_DURATION_SECONDS } from "../../../src/domain/auth/session-duration.shared.ts";
import { listUsers } from "../../../src/use-cases/auth/list-users.server.ts";
import { login } from "../../../src/use-cases/auth/login.server.ts";
import { resolveSession } from "../../../src/use-cases/auth/resolve-session.server.ts";
import { seedUsers } from "../../../src/use-cases/auth/seed-users.server.ts";

it("неудачный вход сохраняет текущую сессию до истечения срока", () =>
  rollbackTest("read committed", async ({ db, now }) => {
    await seedUsers(db, now());
    const [user] = await listUsers(db);

    expect(await resolveSession(db, undefined, now())).toBeNull();
    const result = await login(db, user.id, undefined, now);

    assert(result.success);
    expect(result.value.user).toEqual(user);
    const { token } = result.value;

    expect(await login(db, 999999n, token, now)).toStrictEqual(err({ code: "NOT_FOUND" }));
    expect(await resolveSession(db, token, now())).toEqual(user);

    const expiresAt = new Date(now().getTime() + SESSION_DURATION_SECONDS * 1000);

    expect(await resolveSession(db, token, new Date(expiresAt.getTime() - 1))).toEqual(user);
    expect(await resolveSession(db, token, expiresAt)).toBeNull();
  }));
