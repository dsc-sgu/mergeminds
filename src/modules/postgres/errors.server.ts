type PostgresErrorShape = {
  code?: unknown;
  constraint?: unknown;
  cause?: unknown;
};

export function isPostgresError(error: unknown, code: string, constraint: string): boolean {
  let current: unknown = error;

  for (let depth = 0; depth < 5 && typeof current === "object" && current !== null; depth++) {
    const candidate = current as PostgresErrorShape;

    if (candidate.code === code && candidate.constraint === constraint) {
      return true;
    }

    current = candidate.cause;
  }

  return false;
}
