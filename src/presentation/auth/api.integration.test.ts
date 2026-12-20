import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import type { RouterClient } from "@orpc/server";
import { RPCHandler } from "@orpc/server/fetch";
import { describe, expect, it, vi } from "vitest";
import { clock } from "../../../tests/helpers/clock";
import { isolatedDatabase, rollbackTest } from "../../../tests/helpers/database";
import { api } from "../../app/api.server.ts";
import { createContext } from "../../app/create-context.server.ts";
import type { RequestContext } from "../../app/request-context.server.ts";
import { connect, type Db } from "../../modules/postgres/public.server.ts";
import { seedUsers } from "../../use-cases/auth/seed-users.server.ts";
import type { CookieAdapter } from "./cookie.server.ts";

const handler = new RPCHandler<RequestContext>(api);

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
  const client: RouterClient<typeof api> = createORPCClient(
    new RPCLink({
      url: options.requestUrl ?? "http://127.0.0.1:3000/rpc",
      fetch: async (request) => {
        const { response } = await handler.handle(request, {
          prefix: "/rpc",
          context: await createContext({
            ...context,
            requestUrl: request.url,
            isProduction: options.isProduction ?? false,
            cookies,
          }),
        });

        return response ?? new Response(null, { status: 404 });
      },
    }),
  );

  return { client: client.auth, cookies, setCookie };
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

  it("повторный вход заменяет сессию и отзывает старый токен", () =>
    rollbackTest(async (context) => {
      await seedUsers(context.db, context.now());

      const { client, cookies } = clientFor(context);
      const [first, second] = await client.users();

      await client.login({ userId: first.id });
      const previousToken = cookies.getCookie("session");

      expect(previousToken).toEqual(expect.any(String));

      const oldSession = clientFor(context, { initialToken: previousToken }).client;

      expect(await oldSession.me()).toEqual(first);

      await client.login({ userId: second.id });

      expect(await client.me()).toEqual(second);
      await expect(oldSession.me()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    }));

  it.each([
    { requestUrl: "https://example.test/rpc", isProduction: false },
    { requestUrl: "http://internal:3000/rpc", isProduction: true },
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

  it("при ошибке записи новой сессии сохраняет прежнюю и не выдаёт cookie", async () => {
    const database = await isolatedDatabase("login");
    const observer = connect(database.url);

    try {
      // Вынуждаем юзкейс открыть именно READ COMMITTED, даже если default другой.
      const databaseName = new URL(database.url).pathname.slice(1);

      await database.pool.query(`ALTER DATABASE "${databaseName}"
        SET default_transaction_isolation TO 'repeatable read'`);
      // Уже открытое соединение не подхватит новый default до переподключения.
      await database.pool.query("SET default_transaction_isolation TO 'repeatable read'");
      const context = { db: database.db, now: clock().now };

      await seedUsers(context.db, context.now());
      await database.pool.query(`CREATE FUNCTION require_read_committed() RETURNS trigger
        LANGUAGE plpgsql AS $$ BEGIN
          IF current_setting('transaction_isolation') <> 'read committed' THEN
            RAISE EXCEPTION 'expected read committed';
          END IF;
          RETURN NEW;
        END; $$`);
      await database.pool.query(`CREATE TRIGGER require_read_committed BEFORE INSERT ON sessions
        FOR EACH ROW EXECUTE FUNCTION require_read_committed()`);

      const { client, cookies, setCookie } = clientFor(context);
      const [first, second] = await client.users();

      await client.login({ userId: first.id });
      const previousToken = cookies.getCookie("session");
      const previousSession = clientFor(
        { db: observer.db, now: context.now },
        { initialToken: previousToken },
      ).client;

      expect(await previousSession.me()).toEqual(first);
      setCookie.mockClear();
      await database.pool.query(`ALTER TABLE sessions ADD CONSTRAINT reject_new_session
        CHECK (user_id <> ${second.id})`);

      await expect(client.login({ userId: second.id })).rejects.toMatchObject({
        code: "INTERNAL_SERVER_ERROR",
      });
      expect(setCookie).not.toHaveBeenCalled();
      expect(cookies.getCookie("session")).toBe(previousToken);
      expect(await previousSession.me()).toEqual(first);
    } finally {
      await observer.pool.end();
      await database.close();
    }
  });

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
