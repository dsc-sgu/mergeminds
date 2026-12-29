export type ResultError = { code: string };
export type Success<T> = { success: true; value: T };
export type Failure<E extends ResultError> = { success: false; error: E };
export type Result<T, E extends ResultError> = Success<T> | Failure<E>;

export function ok(): Success<void>;
export function ok<T>(value: T): Success<T>;
export function ok<T>(value?: T): Success<T | undefined> {
  return { success: true, value };
}

export function err<const E extends ResultError>(error: E): Failure<E> {
  return { success: false, error };
}
