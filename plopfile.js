import { existsSync, readFileSync } from "node:fs";

function hasProperty(path, name) {
  // Conservative preflight only. Existing files are changed solely at Plop markers.
  const text = readFileSync(path, "utf8");

  return (
    new RegExp(String.raw`(?:^|[,{\n])\s*(?:${name}|["']${name}["'])\s*(?::|(?=[,}]))`).test(
      text,
    ) || new RegExp(String.raw`\bimport\s*\{[^}]*\bas\s+${name}\b`).test(text)
  );
}

const valid = (name) => /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(name) || "Use kebab-case";

export default function generators(plop) {
  plop.setActionType("validate-module", (answers) => {
    if (
      valid(answers.name) !== true ||
      [
        "class",
        "default",
        "import",
        "export",
        "new",
        "var",
        "const",
        "let",
        "function",
        "return",
        "delete",
        "typeof",
        "void",
        "null",
        "true",
        "false",
      ].includes(answers.name)
    ) {
      throw new Error("Недопустимое имя модуля");
    }

    if (existsSync(`src/presentation/${answers.name}`)) {
      throw new Error("Модуль уже существует");
    }

    for (const [file, markers] of Object.entries({
      "src/app/api.server.ts": ["// plop:imports", "// plop:api"],
      "src/app/contract.shared.ts": ["// plop:imports", "// plop:contracts"],
      "src/app/create-context.server.ts": ["// plop:imports", "// plop:actions"],
    })) {
      const text = readFileSync(file, "utf8");

      for (const marker of markers) {
        if (!text.includes(marker)) {
          throw new Error(`Нет маркера ${marker} в ${file}`);
        }
      }
    }

    const property = plop.getHelper("camelCase")(answers.name);

    if (
      [
        "api",
        "implement",
        "entry",
        "input",
        "context",
        "errors",
        "row",
        "pgTable",
        "bigint",
        "timestamp",
        "eq",
        "transaction",
        "contract",
        "os",
        "serialize",
      ].includes(property)
    ) {
      throw new Error("Имя модуля конфликтует с именами в сгенерированном коде");
    }

    if (
      hasProperty("src/app/api.server.ts", property) ||
      hasProperty("src/app/contract.shared.ts", property) ||
      hasProperty("src/app/create-context.server.ts", property)
    ) {
      throw new Error("Имя модуля уже занято в API или контракте");
    }

    answers.audit = Boolean(answers.updatedAt || answers.updatedBy);

    return "Новый модуль проверен";
  });
  plop.setActionType("validate-procedure", (answers) => {
    if (valid(answers.module) !== true || valid(answers.name) !== true) {
      throw new Error("Недопустимое имя");
    }

    if (existsSync(`src/use-cases/${answers.module}/${answers.name}.server.ts`)) {
      throw new Error("Процедура уже существует");
    }

    for (const [file, marker] of [
      ["contract.shared.ts", "// plop:contracts"],
      ["api.server.ts", "// plop:handlers"],
      ["api.server.ts", "// plop:actions"],
      ["api.integration.test.ts", "// plop:scenarios"],
    ]) {
      if (!readFileSync(`src/presentation/${answers.module}/${file}`, "utf8").includes(marker)) {
        throw new Error(`Нет маркера ${marker}`);
      }
    }

    if (
      !readFileSync("src/app/create-context.server.ts", "utf8").includes(
        `// plop:${answers.module}-actions`,
      )
    ) {
      throw new Error("Нет маркера операций в сборке контекста");
    }

    const property = plop.getHelper("camelCase")(answers.name);

    for (const file of ["contract.shared.ts", "api.server.ts"]) {
      if (hasProperty(`src/presentation/${answers.module}/${file}`, property)) {
        throw new Error("Имя процедуры уже занято");
      }
    }

    return "Процедура проверена";
  });
  plop.setGenerator("module", {
    description: "Создать CRUD-сценарии в трёх слоях",
    prompts: [
      { type: "input", name: "name", validate: valid },
      { type: "confirm", name: "updatedAt", default: false },
      { type: "confirm", name: "updatedBy", default: false },
    ],
    actions: [{ type: "validate-module" }]
      .concat(
        Object.entries({
          presentation: [
            "contract.shared.ts",
            "api.server.ts",
            "client.ui.ts",
            "api.integration.test.ts",
          ],
          data: ["schema.server.ts", "queries.server.ts"],
          "use-cases": [
            "create.server.ts",
            "get.server.ts",
            "list.server.ts",
            "delete.server.ts",
            "update.server.ts",
          ],
        }).flatMap(([layer, files]) =>
          files.map((file) => ({
            type: "add",
            path: `src/${layer}/{{name}}/${file}`,
            templateFile: `generators/module/${file}.hbs`,
            abortOnFail: true,
          })),
        ),
      )
      .concat([
        {
          type: "append",
          unique: false,
          path: "src/app/contract.shared.ts",
          pattern: "// plop:imports",
          template:
            "import { contract as {{camelCase name}} } from '../presentation/{{name}}/contract.shared.ts';",
        },
        {
          type: "append",
          unique: false,
          path: "src/app/contract.shared.ts",
          pattern: "// plop:contracts",
          template: "  {{camelCase name}},",
        },
        {
          type: "append",
          unique: false,
          path: "src/app/api.server.ts",
          pattern: "// plop:imports",
          template:
            "import { api as {{camelCase name}} } from '../presentation/{{name}}/api.server.ts';",
        },
        {
          type: "append",
          unique: false,
          path: "src/app/api.server.ts",
          pattern: "// plop:api",
          template: "  {{camelCase name}},",
        },
        {
          type: "append",
          unique: false,
          path: "src/app/create-context.server.ts",
          pattern: "// plop:imports",
          template: ["create", "get", "list", "delete", "update"]
            .map(
              (action) =>
                `import { run as {{camelCase name}}${action} } from '../use-cases/{{name}}/${action}.server.ts';`,
            )
            .join("\n"),
        },
        {
          type: "append",
          unique: false,
          path: "src/app/create-context.server.ts",
          pattern: "// plop:actions",
          template: `    {{camelCase name}}: {
      create: () => {{camelCase name}}create(db, now()),
      get: {{camelCase name}}get.bind(null, db),
      list: () => {{camelCase name}}list(db),
      delete: {{camelCase name}}delete.bind(null, db),
      update: {{#if audit}}(input: { id: bigint{{#if updatedBy}}; user: { id: bigint }{{/if}} }) => {{camelCase name}}update(db, input.id{{#if updatedAt}}, now(){{/if}}{{#if updatedBy}}, input.user.id{{/if}}){{else}}{{camelCase name}}update{{/if}},
      // plop:{{name}}-actions
    },`,
        },
      ]),
  });
  plop.setGenerator("screen", {
    description: "Создать защищённый экран Mantine",
    prompts: [{ type: "input", name: "name", validate: valid }],
    actions: [
      {
        type: "add",
        path: "src/routes/_authenticated.{{name}}.tsx",
        template:
          "import { createFileRoute } from '@tanstack/react-router';\nimport { Title } from '@mantine/core';\n\nexport const Route = createFileRoute('/_authenticated/{{name}}')({ component: () => <Title>{{name}}</Title> });\n",
      },
    ],
  });
  plop.setGenerator("procedure", {
    description: "Создать процедуру, юзкейс и заготовку сценариев",
    prompts: [
      { type: "input", name: "module", validate: valid },
      { type: "input", name: "name", validate: valid },
    ],
    actions: (answers) => [
      { type: "validate-procedure" },
      {
        type: "append",
        unique: false,
        path: "src/presentation/{{module}}/contract.shared.ts",
        pattern: "// plop:contracts",
        template:
          "  {{camelCase name}}: oc.input(z.object({})).output(z.object({})).errors({ NOT_IMPLEMENTED: {} }),",
      },
      {
        type: "add",
        path: "src/use-cases/{{module}}/{{name}}.server.ts",
        template: "export function run(): null {\n  return null;\n}\n",
      },
      {
        type: "append",
        unique: false,
        path: "src/app/create-context.server.ts",
        pattern: "// plop:imports",
        template:
          "import { run as {{camelCase module}}_{{camelCase name}} } from '../use-cases/{{module}}/{{name}}.server.ts';",
      },
      {
        type: "append",
        unique: false,
        path: "src/app/create-context.server.ts",
        pattern: new RegExp(`// plop:${answers.module}-actions`),
        template: "      {{camelCase name}}: {{camelCase module}}_{{camelCase name}},",
      },
      {
        type: "append",
        unique: false,
        path: "src/presentation/{{module}}/api.server.ts",
        pattern: "// plop:actions",
        template: "    {{camelCase name}}: () => Record<string, never> | null;",
      },
      {
        type: "append",
        unique: false,
        path: "src/presentation/{{module}}/api.server.ts",
        pattern: "// plop:handlers",
        template: `  {{camelCase name}}: os.{{camelCase name}}.handler(({ context, errors }) => {
    const result = context.{{camelCase module}}.{{camelCase name}}();

    if (!result) {
      throw errors.NOT_IMPLEMENTED();
    }

    return result;
  }),`,
      },
      {
        type: "append",
        unique: false,
        path: "src/presentation/{{module}}/api.integration.test.ts",
        pattern: "// plop:scenarios",
        template: `  it("{{name}} сообщает, что сценарий ещё не реализован", () =>
    rollbackTest(async (context) => {
      const { client } = clientFor(context);

      await expect(client.{{camelCase name}}({})).rejects.toMatchObject({ code: "NOT_IMPLEMENTED" });
    }));
`,
      },
      {
        type: "add",
        path: "src/presentation/{{module}}/{{name}}.scenarios.md",
        template:
          "# {{name}}\n\nПеред реализацией описать наблюдаемые результаты:\n\n- успешный сценарий\n- недопустимый вход\n- отсутствие объекта\n- отсутствие права\n- конкурентный вызов, если меняется инвариант\n",
      },
    ],
  });
}
