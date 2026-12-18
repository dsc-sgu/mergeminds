import { describe, expect, it, vi } from "vitest";
import { readConfig } from "./public.server.ts";

describe("конфигурация процесса", () => {
  it.each(["postgres://user:password@host/database", "postgresql://host/database"])(
    "принимает URL из окружения: %s",
    (value) => {
      expect(readConfig({ DATABASE_URL: value }).DATABASE_URL).toBe(value);
    },
  );

  it.each([
    undefined,
    "",
    "invalid-secret",
    "postgres:secret",
    "postgresql:///database",
    "https://user:secret@host/database",
  ])("отклоняет отсутствующий или некорректный URL без раскрытия значения", (value) => {
    expect(() => readConfig({ DATABASE_URL: value })).toThrow(
      "Некорректные переменные окружения: DATABASE_URL",
    );
  });

  it("по умолчанию выбирает уровень info и допускает отсутствие HOST и PORT", () => {
    const config = readConfig({ DATABASE_URL: "postgres://host/database" });

    expect(config.LOG_LEVEL).toBe("info");
    expect(config.HOST).toBeUndefined();
    expect(config.PORT).toBeUndefined();
  });

  it("принимает HOST и числовой PORT, включая 0", () => {
    const config = readConfig({
      DATABASE_URL: "postgres://host/database",
      HOST: "127.0.0.1",
      PORT: "0",
    });

    expect(config.HOST).toBe("127.0.0.1");
    expect(config.PORT).toBe(0);
  });

  it.each(["", "abc", "-1", "65536", "3000.5"])("отклоняет некорректный PORT: %s", (port) => {
    expect(() => readConfig({ DATABASE_URL: "postgres://host/database", PORT: port })).toThrow(
      "Некорректные переменные окружения: PORT",
    );
  });

  it("отклоняет пустой HOST", () => {
    expect(() => readConfig({ DATABASE_URL: "postgres://host/database", HOST: "" })).toThrow(
      "Некорректные переменные окружения: HOST",
    );
  });

  it("отклоняет неизвестный уровень логирования без вывода значения", () => {
    expect(() =>
      readConfig({ DATABASE_URL: "postgres://host/database", LOG_LEVEL: "secret" }),
    ).toThrow("Некорректные переменные окружения: LOG_LEVEL");
  });

  it("блокирует чтение серверной переменной в браузере", () => {
    vi.stubGlobal("window", {});

    try {
      const config = readConfig({ DATABASE_URL: "postgres://user:secret@host/database" });

      expect(() => config.DATABASE_URL).toThrow("Серверная конфигурация недоступна в браузере");
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
