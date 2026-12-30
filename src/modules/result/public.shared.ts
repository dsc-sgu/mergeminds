const marker = Symbol();

export type ResultError = { code: string };
export type Success<T> = { readonly [marker]: true; success: true; value: T };
export type Failure<E extends ResultError> = { readonly [marker]: true; success: false; error: E };
export type Result<T, E extends ResultError> = Success<T> | Failure<E>;

export function ok(): Success<void>;
export function ok<T>(value: T): Success<T>;
export function ok<T>(value?: T): Success<T | undefined> {
  return { [marker]: true, success: true, value };
}

export function err<const E extends ResultError>(error: E): Failure<E> {
  return { [marker]: true, success: false, error };
}

export function isResult(value: unknown): value is Result<unknown, ResultError> {
  return typeof value === "object" && value !== null && Object.hasOwn(value, marker);
}

export function unwrap<S extends Success<unknown>, E extends string>(
  result: S | Failure<{ code: E }>,
  errors: Record<E, () => unknown>,
): S["value"] {
  if (!result.success) {
    throw errors[result.error.code]();
  }

  return result.value;
}
