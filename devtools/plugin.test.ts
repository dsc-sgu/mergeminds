import { afterEach, expect, it, vi } from "vitest";
import type { ConfigEnv, UserConfig } from "vite";
import { devTools } from "./plugin.ts";

const valid = {
  command: "serve",
  mode: "development",
  host: "127.0.0.1",
  nodeEnv: "development",
  enabled: "1",
  database: "postgres://mm:mm@127.0.0.1:54329/mm",
} as const;

function active(options: {
  command: ConfigEnv["command"];
  mode: string;
  host?: string;
  nodeEnv: string;
  enabled?: string;
  database: string;
}) {
  vi.stubEnv("NODE_ENV", options.nodeEnv);
  vi.stubEnv("DATABASE_URL", options.database);
  vi.stubEnv("MM_DEVTOOLS", options.enabled);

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
  { enabled: undefined },
  { enabled: "0" },
  { mode: "production" },
  { nodeEnv: "production" },
  { database: "postgres://mm:mm@db.example:54329/mm" },
])("игнорирует запуск с настройками %j", (patch) => {
  expect(active({ ...valid, ...patch })).toBe(false);
});
