import { createEnv } from "@t3-oss/env-core";
import { z } from "zod";

const portSchema = z
  .string()
  .regex(/^\d+$/)
  .transform(Number)
  .pipe(z.number().int().min(0).max(65535))
  .optional();

export function readConfig(environment: NodeJS.ProcessEnv = process.env) {
  return createEnv({
    server: {
      DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/, hostname: /.+/ }),
      HOST: z.string().min(1).optional(),
      PORT: portSchema,
      LOG_LEVEL: z
        .enum(["trace", "debug", "info", "warn", "error", "fatal", "silent"])
        .default("info"),
    },
    clientPrefix: "VITE_",
    client: {},
    runtimeEnvStrict: {
      DATABASE_URL: environment.DATABASE_URL,
      HOST: environment.HOST,
      PORT: environment.PORT,
      LOG_LEVEL: environment.LOG_LEVEL,
    },
    onValidationError: (issues) => {
      const names = [
        ...new Set(
          issues.map((issue) => issue.path?.[0]).filter((name) => typeof name === "string"),
        ),
      ].join(", ");

      throw new Error(`Некорректные переменные окружения: ${names}`);
    },
    onInvalidAccess: () => {
      throw new Error("Серверная конфигурация недоступна в браузере");
    },
  });
}
