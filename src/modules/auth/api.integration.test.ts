import { createRouterClient } from "@orpc/server";
import { describe, expect, it, vi } from "vitest";
import { clock } from "../../../tests/helpers/clock";
import { rollbackTest } from "../../../tests/helpers/database";
import type { Db } from "../postgres/public.server.ts";
import { authApi, createAuthContext, seedUsers, type CookieAdapter } from "./public.server.ts";

const thirtyDaysInSeconds = 60 * 60 * 24 * 30;

type ClientOptions = {
  initialToken?: string;
  requestUrl?: string;
  isProduction?: boolean;
};

function createCookieJar(initial?: Record<string, string>): CookieAdapter {
  const cookies = new Map(Object.entries(initial ?? {}));

  return {
    getCookie: (name) => cookies.get(name),
    setCookie: (name, value, attributes) => {
      if (value && attributes.maxAge > 0) {
        cookies.set(name, value);
      } else {
        cookies.delete(name);
      }
    },
  };
}

function clientFor(context: { db: Db; now: () => Date }, options: ClientOptions = {}) {
  const cookies = createCookieJar(
    options.initialToken ? { session: options.initialToken } : undefined,
  );
  const setCookie = vi.spyOn(cookies, "setCookie");
  const client = createRouterClient(authApi, {
    context: async () => {
      const auth = await createAuthContext({
        db: context.db,
        now: context.now(),
        requestUrl: options.requestUrl ?? "http://127.0.0.1:3000/rpc/auth",
        isProduction: options.isProduction ?? false,
        cookies,
      });

      return { ...context, ...auth };
    },
  });

  return { client, cookies, setCookie };
}

describe("auth: публичный API", () => {
  it("вход выдаёт сессию, выход отзывает доступ", () =>
    rollbackTest(async (context) => {
      await seedUsers(context.db, context.now());

      const { client, cookies, setCookie } = clientFor(context);
      const [user] = await client.users();

      expect(user.createdAt).toBeInstanceOf(Date);
      expect(user.updatedAt).toBeInstanceOf(Date);
      expect(user).not.toHaveProperty("keycloakSubject");

      expect(await client.login({ userId: user.id })).toEqual(user);
      expect(setCookie).toHaveBeenLastCalledWith("session", expect.any(String), {
        path: "/",
        httpOnly: true,
        sameSite: "lax",
        maxAge: thirtyDaysInSeconds,
        secure: false,
      });
      expect(await client.me()).toEqual(user);

      const revokedToken = cookies.getCookie("session");

      expect(revokedToken).toEqual(expect.any(String));

      await client.logout();
      expect(setCookie).toHaveBeenLastCalledWith("session", "", {
        path: "/",
        httpOnly: true,
        sameSite: "lax",
        maxAge: 0,
        secure: false,
      });
      expect(cookies.getCookie("session")).toBeUndefined();
      await expect(client.me()).rejects.toMatchObject({ code: "UNAUTHORIZED" });

      // Повторное использование старого токена тоже не возвращает доступ.
      const replayed = clientFor(context, { initialToken: revokedToken }).client;

      await expect(replayed.me()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    }));

  it.each([
    { requestUrl: "https://example.test/rpc/auth/login", isProduction: false },
    { requestUrl: "http://internal:3000/rpc/auth/login", isProduction: true },
  ])("включает secure при HTTPS или в production: %o", (options) =>
    rollbackTest(async (context) => {
      await seedUsers(context.db, context.now());

      const { client, setCookie } = clientFor(context, options);
      const [user] = await client.users();

      await client.login({ userId: user.id });

      expect(setCookie).toHaveBeenLastCalledWith(
        "session",
        expect.any(String),
        expect.objectContaining({ secure: true }),
      );
    }),
  );

  it("не меняет и не очищает cookie при ошибке коммита транзакции Postgres", () =>
    rollbackTest(async (context) => {
      await seedUsers(context.db, context.now());

      const { client, setCookie } = clientFor(context);
      const [user] = await client.users();

      await client.login({ userId: user.id });
      setCookie.mockClear();

      const originalTransaction = context.db.transaction.bind(context.db);
      const transactionSpy = vi.spyOn(context.db, "transaction").mockImplementation((run) =>
        originalTransaction(async (tx) => {
          await run(tx);

          throw new Error("commit failed");
        }),
      );

      try {
        await expect(client.login({ userId: user.id })).rejects.toThrow("commit failed");
        await expect(client.logout()).rejects.toThrow("commit failed");
        await expect(client.logoutAll()).rejects.toThrow("commit failed");

        expect(setCookie).not.toHaveBeenCalled();
      } finally {
        transactionSpy.mockRestore();
      }

      expect(await client.me()).toEqual(user);
    }));

  it("истёкшая сессия больше не даёт доступ", () =>
    rollbackTest(async (context) => {
      const time = clock();

      await seedUsers(context.db, time.now());

      const { client } = clientFor({ ...context, now: time.now });
      const [user] = await client.users();

      await client.login({ userId: user.id });
      expect(await client.me()).toEqual(user);

      time.set("2026-12-04T12:00:00.000Z");

      await expect(client.me()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    }));

  it("выход со всех устройств отзывает все сессии пользователя", () =>
    rollbackTest(async (context) => {
      await seedUsers(context.db, context.now());

      const first = clientFor(context).client;
      const second = clientFor(context).client;
      const other = clientFor(context).client;
      const [user, otherUser] = await first.users();

      await first.login({ userId: user.id });
      await second.login({ userId: user.id });
      await other.login({ userId: otherUser.id });
      expect(await first.me()).toEqual(user);
      expect(await second.me()).toEqual(user);

      await first.logoutAll();

      await expect(first.me()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
      await expect(second.me()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
      expect(await other.me()).toEqual(otherUser);
    }));

  it.each(["forged", "x".repeat(43)])("поддельный токен не даёт доступ: %s", (token) =>
    rollbackTest(async (context) => {
      const { client } = clientFor(context, { initialToken: token });

      await expect(client.me()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    }),
  );

  it("защищённый API отклоняет анонимного пользователя", () =>
    rollbackTest(async (context) => {
      const { client } = clientFor(context);

      await expect(client.me()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
      await expect(client.logout()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
      await expect(client.logoutAll()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
      await expect(client.login({ userId: 9223372036854775807n })).rejects.toMatchObject({
        code: "NOT_FOUND",
      });
    }));
});
