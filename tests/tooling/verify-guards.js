import assert from "node:assert/strict";
import { withFixture } from "./fixture-workspace.js";
import { mkdirSync, readFileSync, writeFileSync, unlinkSync } from "node:fs";
import { spawnSync } from "node:child_process";

const probes = [
  {
    file: "src/use-cases/courses/guard-probe.server.ts",
    command: ["easement", "check"],
    source: 'export { runPostgresTransaction } from "@/modules/postgres/transaction.server.ts";',
    expected: "raw_transaction surface",
  },
  {
    file: "src/use-cases/courses/support/guard-probe.server.ts",
    command: ["easement", "check"],
    source:
      'import type { Db } from "@/modules/postgres/public.server.ts"; export const direct = (db: Db) => db.transaction(async () => true);',
    expected: "use_case_support must not use drizzle-orm.PgAsyncDatabase.transaction",
  },
  ...[
    'import ".././../domain/id.shared.ts";',
    'import "../../domain/id.shared.ts";',
    'export type User = import("../../../src/domain/auth/user.shared.ts").User;',
    'import type { User } from "../../../src/domain/auth/user.shared.ts"; export type { User };',
    'export { id } from "../../domain/id.shared.ts";',
    'export * from "../../domain/id.shared.ts";',
    'export const load = () => import("../../domain/id.shared.ts");',
  ].map((source) => ({
    file: "tests/integration/auth/guard-probe.test.ts",
    command: ["oxlint"],
    source,
    expected: "используйте @/",
  })),
  {
    file: "tests/integration/auth/guard-probe.test.ts",
    command: ["oxlint"],
    source:
      'import "./local"; import "../near"; import "@/domain/id.shared.ts"; import "@tests/helpers/clock"; import "vitest";',
    allowed: true,
  },
  {
    file: "src/ui/courses/guard-probe.shared.tsx",
    command: ["oxlint"],
    source: "export const value = 1;",
    expected: "Файл модуля должен иметь суффикс",
  },
  {
    file: "src/ui/courses/guard-probe.ts",
    command: ["oxlint"],
    source: "export function run() { const value = 1; return value; }",
    expected: "padding-line-between-statements",
  },
  {
    file: "src/ui/courses/guard-probe.ts",
    command: ["oxlint"],
    source: "export function run() { if (true) return 1; }",
    expected: "curly",
  },
  {
    file: "src/ui/courses/guard-probe.ts",
    command: ["oxlint"],
    source: "export const value = true ? 1 : false ? 2 : 3;",
    expected: "no-nested-ternary",
  },
  {
    file: "src/ui/courses/guard-probe.ts",
    command: ["oxlint"],
    source:
      "export function run() { console.log(1); console.log(2); console.log(3); console.log(4); console.log(5); console.log(6); console.log(7); }",
    expected: "max-unseparated-statements",
  },
  {
    file: "src/ui/courses/guard-probe.ts",
    command: ["oxlint"],
    source: 'import { sql } from "drizzle-orm"; export const query = sql`DELETE FROM other_table`;',
    expected: "module-boundaries",
  },
  {
    file: "src/ui/courses/guard-probe.ts",
    command: ["oxlint", "--type-aware", "--type-check"],
    source: 'export const wrong: number = "bad";',
    expected: "TS2322",
  },
  {
    file: "src/ui/courses/guard-probe.ts",
    command: ["oxlint", "--type-aware", "--type-check"],
    source:
      'export function incomplete(value: "one" | "two") { switch(value) { case "one": return 1; } }',
    expected: "switch-exhaustiveness-check",
  },
  {
    file: "src/modules/postgres/guard-probe.server.ts",
    command: ["easement", "check"],
    source: 'export { coursesApi } from "../../api/courses/api.server.ts";',
    expected: "dependency",
  },
  {
    file: "src/ui/courses/guard-probe.ts",
    command: ["easement", "check"],
    source: 'export { clock } from "../../../tests/helpers/clock";',
    expected: "dependency",
  },
  {
    file: "src/routes/guard-probe.ts",
    command: ["easement", "check"],
    source: 'export { getDatabase } from "../app/database.server.ts";',
    expected: "privacy",
  },
  {
    file: "src/api/courses/guard-probe.server.ts",
    command: ["easement", "check"],
    source: 'export { listCourses } from "@/data/courses/queries.server.ts";',
    expected: "api -> data",
  },
  {
    file: "src/routes/guard-probe.ts",
    command: ["easement", "check"],
    source: 'export { listCourses } from "../data/courses/queries.server.ts";',
    expected: "routes -> data",
  },
  {
    file: "src/api/courses/guard-probe.server.ts",
    command: ["easement", "check"],
    source: `import { os } from "@orpc/server";
import type { ContextWithDatabase } from "../../app/request-context.server.ts";

export const middleware = os.$context<ContextWithDatabase>().middleware(({ context }) =>
  context.db.select(),
);`,
    expected: "api must not use drizzle-orm.BasePgAsyncDatabase.select",
  },
  {
    file: "src/routes/guard-probe.ts",
    command: ["easement", "check"],
    source: `import type { ContextWithDatabase } from "../app/request-context.server.ts";

export const loader = ({ context: { db: connection } }: { context: ContextWithDatabase }) =>
  connection["selectDistinct"]();`,
    expected: "routes must not use drizzle-orm.BasePgAsyncDatabase.selectDistinct",
  },
  {
    file: "src/routes/guard-probe.ts",
    command: ["easement", "check"],
    source: `import type { ContextWithDatabase } from "../app/request-context.server.ts";

type Source = Parameters<ContextWithDatabase["db"]["$count"]>[0];

export const loader = (context: ContextWithDatabase, source: Source) => context.db.$count(source);`,
    expected: "routes must not use drizzle-orm.BasePgAsyncDatabase.$count",
  },
  {
    file: "src/use-cases/courses/guard-probe.server.ts",
    command: ["easement", "check"],
    source:
      'import { listCourses } from "./list.server.ts";\n\nexport const read = (...args: Parameters<typeof listCourses>) => listCourses(...args);',
    expected: "isolation",
  },
  {
    file: "src/use-cases/courses/support/guard-probe.server.ts",
    command: ["easement", "check"],
    source: 'export { listCourses } from "../list.server.ts";',
    expected: "use_case_support -> use_cases",
  },
  {
    file: "src/domain/auth/guard-probe.server.ts",
    command: ["easement", "check"],
    source:
      'import { listUsers } from "../../use-cases/auth/list-users.server.ts";\n\nexport const read = (...args: Parameters<typeof listUsers>) => listUsers(...args);',
    expected: "domain -> use_cases",
  },
];

function checkPresentationBoundaries() {
  const ui = "src/ui/auth/guard-probe.ui.ts";
  const api = "src/api/auth/guard-probe.server.ts";
  const domain = "src/domain/auth/guard-probe.server.ts";
  const shared = "src/domain/guard-probe.shared.ts";
  const backend = [
    domain,
    shared,
    "src/data/guard-probe.server.ts",
    "src/use-cases/auth/guard-probe.server.ts",
    "src/use-cases/courses/support/guard-probe.server.ts",
  ];
  const sources = new Map();

  function add(file, source, expected) {
    const lines = sources.get(file) ?? [];

    lines.push({ source, expected });
    sources.set(file, lines);
  }

  add(ui, 'export type { login } from "@/use-cases/auth/login.server.ts";', "ui -> use_cases");
  add(ui, 'export type { UseCases } from "@/app/bind-use-cases.server.ts";', "ui -> bindings");
  add(ui, 'import "@/data/auth/users.server.ts";', "ui -> data");

  add(ui, 'import "@/api/auth/api.server.ts";', "privacy");
  add(ui, 'import "@/api/auth/cookie.server.ts";', "privacy");
  add(api, 'import "@/ui/auth/client.ui.ts";', "api -> ui");
  add(api, 'import "@/use-cases/auth/login.server.ts";', "api -> use_cases");

  function forbid(files, packages) {
    for (const file of files) {
      for (const name of packages) {
        add(file, `import "${name}";`, "external");
      }
    }
  }

  // SCIP видит только разрешённые импорты. Эти драйверы не установлены напрямую,
  // поэтому даём им локальные декларации внутри временной фикстуры.
  for (const name of ["pg-pool", "postgres"]) {
    const directory = `src/node_modules/${name}`;

    mkdirSync(directory, { recursive: true });
    writeFileSync(`${directory}/package.json`, JSON.stringify({ name, version: "1.0.0" }));
    writeFileSync(`${directory}/index.d.ts`, "export {};");
  }

  forbid([ui], ["@orpc/server", "@orpc/server/fetch"]);
  forbid([ui, api, domain, shared], ["drizzle-orm/pg-core", "pg", "pg-pool", "postgres"]);
  forbid([api, ...backend], ["react", "react-dom", "@mantine/hooks", "@tanstack/react-query"]);
  forbid(backend, ["@orpc/client", "@orpc/server", "@orpc/contract", "@orpc/tanstack-query"]);

  // Один проход по графу, но проверяем диагностику каждой строки отдельно.
  for (const [file, lines] of sources) {
    writeFileSync(file, lines.map(({ source }) => source).join("\n"));
  }

  const result = spawnSync("easement", ["check"], { encoding: "utf8" });
  const output = `${result.stdout}${result.stderr}`;
  const diagnostics = output.split("\n");

  assert.equal(result.status, 1, output);

  for (const [file, lines] of sources) {
    lines.forEach(({ source, expected }, index) => {
      const location = `${file}:${index + 1}:`;

      assert.ok(
        diagnostics.some((line) => line.startsWith(location) && line.includes(expected)),
        `${location} ${source} — ожидалось ${expected}\n${output}`,
      );
    });
  }
}

withFixture(() => {
  // Намеренно пробрасываем настоящее подключение из composition root, чтобы проверить
  // вызов метода независимо от запрещённых импортов PostgreSQL в вызывающем файле.
  const wiring = "src/app/request-context.server.ts";
  const originalWiring = readFileSync(wiring, "utf8");

  writeFileSync(
    wiring,
    `${originalWiring}
export type ContextWithDatabase = { db: ReturnType<typeof getDatabase>["db"] };
`,
  );

  for (const probe of probes) {
    try {
      writeFileSync(probe.file, probe.source);
      const result = spawnSync(
        probe.command[0],
        [...probe.command.slice(1), ...(probe.command[0] === "oxlint" ? ["--threads", "2"] : [])],
        { encoding: "utf8" },
      );
      const output = `${result.stdout}${result.stderr}`;

      const label = probe.expected ?? "разрешённые импорты";

      if (
        probe.allowed
          ? result.status !== 0
          : result.status !== 1 || !output.includes(probe.expected)
      ) {
        throw new Error(
          `Проверка ${label} дала неожиданный результат: ${result.status} ${result.signal} ${result.error ?? ""} ${output}`,
        );
      }

      console.log(`PASS ${label}: ${probe.file}`);
    } finally {
      unlinkSync(probe.file);
    }
  }

  checkPresentationBoundaries();
});
