import { describe, expect, it, vi } from "vitest";
import { createLogger } from "./public.server.ts";

describe("структурированные логи", () => {
  it("скрывают секреты в настроенных полях и сохраняют полезный контекст", () => {
    const write = vi.fn<(line: string) => void>();
    const logger = createLogger("info", { write });

    logger.info(
      {
        DATABASE_URL: "postgres://user:db-secret@host/db",
        connectionString: "postgres://user:connection-secret@host/db",
        password: "password-secret",
        token: "token-secret",
        headers: { authorization: "top-auth-secret", cookie: "top-cookie-secret" },
        req: { headers: { authorization: "auth-secret", cookie: "cookie-secret" } },
        courseId: "42",
      },
      "Событие",
    );

    const line = write.mock.calls[0]?.[0] ?? "";

    expect(write).toHaveBeenCalledTimes(1);
    expect(line).not.toContain("secret");
    expect(JSON.parse(line)).toMatchObject({
      courseId: "42",
      DATABASE_URL: "[Redacted]",
      connectionString: "[Redacted]",
      password: "[Redacted]",
      token: "[Redacted]",
      headers: { authorization: "[Redacted]", cookie: "[Redacted]" },
      req: { headers: { authorization: "[Redacted]", cookie: "[Redacted]" } },
    });
  });
});
