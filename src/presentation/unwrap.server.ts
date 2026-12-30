import type { Failure, Success } from "../modules/result/public.shared.ts";

export function unwrap<S extends Success<unknown>, E extends string>(
  result: S | Failure<{ code: E }>,
  errors: Record<E, () => unknown>,
): S["value"] {
  if (!result.success) {
    throw errors[result.error.code]();
  }

  return result.value;
}
