import { describe, expect, expectTypeOf, it } from "vitest";
import { err, isResult, ok, type Failure, type Result, type Success } from "./public.shared.ts";

describe("Result", () => {
  it("возвращает успех без данных или с переданным значением", () => {
    expectTypeOf(ok()).toEqualTypeOf<Success<void>>();
    expect(ok().success).toBe(true);
    expect(ok().value).toBeUndefined();
    expect(ok(1n).value).toBe(1n);
    expectTypeOf(ok(1n)).toEqualTypeOf<Success<bigint>>();
  });

  it("сохраняет код ошибки и данные", () => {
    const failure = err({ code: "CONFLICT", version: 2 });

    expect(failure.success).toBe(false);
    expect(failure.error).toStrictEqual({ code: "CONFLICT", version: 2 });
    expectTypeOf(failure.error.code).toEqualTypeOf<"CONFLICT">();
    expectTypeOf(failure.error.version).toEqualTypeOf<2>();
  });

  it("требует объект ошибки со строковым кодом", () => {
    // @ts-expect-error Строка не содержит поля code.
    err("CONFLICT");
    // @ts-expect-error Поле code обязательно.
    err({ version: 2 });
    // @ts-expect-error Код должен быть строкой.
    err({ code: 2 });
    // @ts-expect-error Ошибка Result должна быть объектом.
    expectTypeOf<Result<void, string>>();
    // @ts-expect-error У ошибки Failure обязателен code.
    expectTypeOf<Failure<{ version: number }>>();
  });

  it("распознаёт результаты и их поверхностные копии", () => {
    const success = ok(1);
    const failure = err({ code: "CONFLICT" });

    expect(isResult(success)).toBe(true);
    expect(isResult(failure)).toBe(true);
    expect(isResult({ ...success })).toBe(true);
    expect(isResult({ ...failure })).toBe(true);
  });

  it("отличает результат от обычных значений и объектов с теми же полями", () => {
    const success = { success: true, value: 1 } as const;
    const failure = { success: false, error: { code: "CONFLICT" } } as const;

    expectTypeOf(success).not.toExtend<Success<number>>();
    expectTypeOf(failure).not.toExtend<Failure<{ code: "CONFLICT" }>>();

    expect(isResult(success)).toBe(false);
    expect(isResult(failure)).toBe(false);
    expect(isResult({ ...failure, [Symbol()]: true })).toBe(false);

    expect(isResult(null)).toBe(false);
    expect(isResult(undefined)).toBe(false);
    expect(isResult(42)).toBe(false);
  });

  it("сохраняет формат JSON без маркера", () => {
    const serialized = JSON.stringify(err({ code: "CONFLICT", id: 2 }));

    expect(serialized).toBe('{"success":false,"error":{"code":"CONFLICT","id":2}}');
    expect(JSON.stringify(ok(1))).toBe('{"success":true,"value":1}');
    expect(JSON.stringify(ok())).toBe('{"success":true}');
    expect(isResult(JSON.parse(serialized))).toBe(false);
  });
});
