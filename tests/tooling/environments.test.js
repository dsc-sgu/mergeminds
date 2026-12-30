import { resolve } from "node:path";
import assert from "node:assert/strict";
import { test } from "node:test";
import { writeFileSync, unlinkSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { withFixture } from "./fixture-workspace.js";

await test("публичные входы и транзитивные границы сред", () => {
  withFixture(() => {
    const run = (config, allowed, expected) => {
      const result = spawnSync("easement", ["check", "-c", config], { encoding: "utf8" });
      const output = `${result.stdout}${result.stderr}`;

      assert.equal(result.status, allowed ? 0 : 1, output);

      if (expected) {
        assert.match(output, expected);
      }
    };

    // Новый файл регистрации и предметный UI не требуют новых исключений.
    const routerProbe = "src/ui/auth/router-probe.ui.ts";
    const moduleRouterProbe = "src/ui/courses/router-probe.ui.ts";
    const routeMetadata = "src/app/extra-route-metadata.ts";

    writeFileSync(
      routeMetadata,
      'export {};\ndeclare module "@tanstack/react-router" { interface StaticDataRouteOption { fixtureMetadata?: string } }\n',
    );
    writeFileSync(routerProbe, 'export { Link } from "@tanstack/react-router";\n');
    writeFileSync(
      moduleRouterProbe,
      `export { Link } from "@tanstack/react-router";
export { coursesContract } from "@/api/courses/contract.shared.ts";
export { summary } from "@/api/courses/schemas.shared.ts";
export { id } from "@/domain/id.shared.ts";
export { z } from "zod";
`,
    );
    run("easement.yml", true);
    run("easement.environments.yml", true);

    writeFileSync(routerProbe, 'export { getRouter } from "../../router.tsx";\n');
    run("easement.yml", false, /dependency/);
    run("easement.environments.yml", false, /dependency|reach/);
    unlinkSync(routerProbe);
    unlinkSync(moduleRouterProbe);
    unlinkSync(routeMetadata);

    // Новый публичный вход самостоятельного модуля не требует изменения Easement.
    const publicEntry = "src/modules/config/public.probe.server.ts";

    writeFileSync(publicEntry, "export const value = 1;\n");
    writeFileSync(
      "src/app/probe.ts",
      'export { value } from "../modules/config/public.probe.server.ts";\n',
    );
    run("easement.yml", true);
    unlinkSync(publicEntry);

    writeFileSync(
      "src/app/probe.ts",
      'export { readConfig } from "../modules/config/config.server.ts";\n',
    );
    run("easement.yml", false, /privacy/);
    unlinkSync("src/app/probe.ts");

    for (const [source, target] of [
      ["server", "browser"],
      ["shared", "server"],
      ["shared", "ui"],
      ["shared", "browser"],
      ["ui", "browser"],
      ["browser", "server"],
    ]) {
      writeFileSync(`src/ui/courses/target.${target}.ts`, "export const value = 1;\n");
      // Несуффиксный посредник не должен скрывать достижимость.
      writeFileSync(
        "src/app/middle.ts",
        `export { value } from "../ui/courses/target.${target}.ts";\n`,
      );
      const probe = `src/ui/courses/probe.${source}.ts`;

      writeFileSync(probe, 'export { value } from "@/app/middle.ts";\n');
      run("easement.environments.yml", false, /reach/);
      unlinkSync(probe);
      unlinkSync(`src/ui/courses/target.${target}.ts`);
      unlinkSync("src/app/middle.ts");
    }

    writeFileSync("src/app/middle.ts", 'export { readFileSync } from "node:fs";\n');
    writeFileSync("src/app/probe.shared.ts", 'export { readFileSync } from "./middle.ts";\n');
    run("easement.environments.yml", false, /reach|dependency/);
    unlinkSync("src/app/probe.shared.ts");
    unlinkSync("src/app/middle.ts");

    for (const entry of [
      "src/modules/config/public.server.ts",
      "src/modules/logging/public.server.ts",
      "src/modules/postgres/public.server.ts",
      "src/api/auth/api.server.ts",
      "src/api/auth/contract.shared.ts",
      "src/modules/navigation/public.shared.ts",
      "src/api/courses/api.server.ts",
      "src/api/courses/contract.shared.ts",
    ]) {
      const result = spawnSync(
        process.execPath,
        [
          "--import",
          resolve("scripts/register-src.ts"),
          "--input-type=module",
          "-e",
          `await import('./${entry}')`,
        ],
        { encoding: "utf8" },
      );

      assert.equal(result.status, 0, result.stderr);
    }
  });
});
