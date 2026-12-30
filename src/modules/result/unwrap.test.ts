import { describe, expect, expectTypeOf, it, vi } from "vitest";
import { err, ok, unwrap, type Result } from "./public.shared.ts";

describe("unwrap", () => {
  const errors = { NOT_FOUND: () => new Error("Курс не найден") };

  it("возвращает успешное значение, даже если оно совпадает с кодом ошибки", () => {
    expect(unwrap(ok("NOT_FOUND"), errors)).toBe("NOT_FOUND");
    expect(unwrap(ok(1n), errors)).toBe(1n);
    expect(unwrap(ok(null), errors)).toBeNull();
  });

  it("выбрасывает исключение для кода ошибки", () => {
    expect(() => unwrap(err({ code: "NOT_FOUND" }), errors)).toThrow("Курс не найден");
  });

  it("вызывает только фабрику для кода отказа", () => {
    const factories = {
      NOT_FOUND: vi.fn(errors.NOT_FOUND),
      FORBIDDEN: vi.fn(() => new Error("Нет доступа")),
    };

    expect(() => unwrap(err({ code: "FORBIDDEN" }), factories)).toThrow("Нет доступа");
    expect(factories.FORBIDDEN).toHaveBeenCalledOnce();
    expect(factories.NOT_FOUND).not.toHaveBeenCalled();
  });

  it("сохраняет типы успешных значений и требует обработать все ошибки", () => {
    function read(result: Result<string | bigint, { code: "NOT_FOUND" } | { code: "FORBIDDEN" }>) {
      // @ts-expect-error Не хватает фабрики FORBIDDEN.
      unwrap(result, errors);

      return unwrap(result, { ...errors, FORBIDDEN: () => new Error("Нет доступа") });
    }

    expectTypeOf(read).returns.toEqualTypeOf<string | bigint>();
  });
});
