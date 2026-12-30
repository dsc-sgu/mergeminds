import { QueryClient, type QueryKey } from "@tanstack/react-query";

function hashQueryKey(key: QueryKey) {
  return JSON.stringify(key, (_, value: unknown) => {
    // Экранируем и строки, чтобы пользовательский ввод не совпал с кодировкой bigint.
    if (typeof value === "bigint") {
      return String(value);
    }

    if (typeof value === "string") {
      return "#" + value;
    }

    if (value !== null && typeof value === "object" && !Array.isArray(value)) {
      return Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)));
    }

    return value;
  });
}

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: { queries: { staleTime: 30_000, queryKeyHashFn: hashQueryKey } },
  });
}
