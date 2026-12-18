import { createRouterClient } from "@orpc/server";
import { describe, expect, it, vi } from "vitest";
import type { Db } from "../postgres/public.server.ts";
import { authApi, createAuthContext, type CookieAttributes } from "./public.server.ts";

const thirtyDaysInSeconds = 60 * 60 * 24 * 30;

describe("политика session cookie", () => {
  it("читает cookie по имени session и выставляет атрибуты при записи и очистке", async () => {
    const readNames: string[] = [];
    const writes: Array<{ name: string; value: string; attributes: CookieAttributes }> = [];
    const { sessionCookie } = await createAuthContext({
      db: {} as Db,
      now: new Date("2026-11-04T12:00:00.000Z"),
      requestUrl: "http://localhost:3000/rpc/auth/login",
      isProduction: false,
      cookies: {
        getCookie: (name) => {
          readNames.push(name);

          return undefined;
        },
        setCookie: (name, value, attributes) => {
          writes.push({ name, value, attributes });
        },
      },
    });

    sessionCookie.set("next-token");
    sessionCookie.clear();

    expect(readNames).toEqual(["session"]);
    expect(writes).toEqual([
      {
        name: "session",
        value: "next-token",
        attributes: {
          path: "/",
          httpOnly: true,
          sameSite: "lax",
          maxAge: thirtyDaysInSeconds,
          secure: false,
        },
      },
      {
        name: "session",
        value: "",
        attributes: {
          path: "/",
          httpOnly: true,
          sameSite: "lax",
          maxAge: 0,
          secure: false,
        },
      },
    ]);
  });

  it.each([
    { requestUrl: "https://example.test/rpc/auth/login", isProduction: false },
    { requestUrl: "http://internal:3000/rpc/auth/login", isProduction: true },
  ])("включает secure при HTTPS или в production: %o", async (options) => {
    let saved: CookieAttributes | undefined;
    const { sessionCookie } = await createAuthContext({
      db: {} as Db,
      now: new Date("2026-11-04T12:00:00.000Z"),
      requestUrl: options.requestUrl,
      isProduction: options.isProduction,
      cookies: {
        getCookie: () => undefined,
        setCookie: (_name, _value, attributes) => {
          saved = attributes;
        },
      },
    });

    sessionCookie.set("token");

    expect(saved?.secure).toBe(true);
  });
});

describe("порядок commit -> session cookie", () => {
  it("не меняет и не очищает cookie при ошибке транзакции Postgres", async () => {
    const set = vi.fn();
    const clear = vi.fn();
    const failingDb = {
      transaction: vi.fn().mockRejectedValue(new Error("commit failed")),
    } as unknown as Db;
    const client = createRouterClient(authApi, {
      context: {
        db: failingDb,
        now: () => new Date("2026-11-04T12:00:00.000Z"),
        user: {
          id: 1n,
          fullName: "Анна Иванова",
          email: "anna@example.test",
          createdAt: "2026-11-04T12:00:00.000Z",
          updatedAt: "2026-11-04T12:00:00.000Z",
        },
        sessionCookie: { token: "a".repeat(43), set, clear },
      },
    });

    await expect(client.login({ userId: 1n })).rejects.toThrow("commit failed");
    await expect(client.logout()).rejects.toThrow("commit failed");
    await expect(client.logoutAll()).rejects.toThrow("commit failed");

    expect(set).not.toHaveBeenCalled();
    expect(clear).not.toHaveBeenCalled();
  });
});
