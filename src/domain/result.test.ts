import { expect, expectTypeOf, it } from "vitest";
import { err, ok, type Failure, type Result, type Success } from "./result.shared.ts";

it("возвращает успех без данных или с переданным значением", () => {
  expectTypeOf(ok()).toEqualTypeOf<Success<void>>();
  expect(ok()).toStrictEqual({ success: true, value: undefined });
  expectTypeOf(ok(1n)).toEqualTypeOf<Success<bigint>>();
});

it("сохраняет код ошибки и данные", () => {
  const failure = err({ code: "CONFLICT", version: 2 });

  expect(failure).toStrictEqual({ success: false, error: { code: "CONFLICT", version: 2 } });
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
