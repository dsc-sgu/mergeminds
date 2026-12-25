import { afterEach, expect, it, vi } from "vitest";
import type { ConfigEnv, UserConfig } from "vite";
import { devTools } from "./plugin.ts";

const valid = {
  command: "serve",
  mode: "development",
  host: "127.0.0.1",
  nodeEnv: "development",
  database: "postgres://mm:mm@127.0.0.1:54329/mm",
  token: "aa".repeat(32),
} as const;

function active(options: {
  command: ConfigEnv["command"];
  mode: string;
  host?: string;
  nodeEnv: string;
  database: string;
  token: string;
}) {
  vi.stubEnv("NODE_ENV", options.nodeEnv);
  vi.stubEnv("DATABASE_URL", options.database);
  vi.stubEnv("MM_DEVTOOLS_TOKEN", options.token);

  const apply = devTools().apply;
  const config: UserConfig = { server: options.host ? { host: options.host } : undefined };

  expect(typeof apply).toBe("function");

  return typeof apply === "function" ? apply(config, options) : null;
}

afterEach(() => vi.unstubAllEnvs());

it("подключает панель только к явно настроенному локальному Vite dev-серверу", () => {
  expect(active(valid)).toBe(true);
});

it.each([
  { command: "build" as const },
  { host: "0.0.0.0" },
  { host: undefined },
  { mode: "production" },
  { nodeEnv: "production" },
  { database: "postgres://mm:mm@db.example:54329/mm" },
  { token: "" },
  { token: "a".repeat(63) },
  { token: "a".repeat(65) },
  { token: "g".repeat(64) },
])("игнорирует запуск с настройками %j", (patch) => {
  expect(active({ ...valid, ...patch })).toBe(false);
});
