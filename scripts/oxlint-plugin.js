import { posix } from "node:path";

export default {
  meta: { name: "project" },
  rules: {
    "no-deep-relative-imports": {
      meta: {
        type: "problem",
        schema: [],
        messages: {
          deep: "Для импортов из src используйте @/, из tests — @tests/, из devtools — @devtools/",
        },
      },
      create(context) {
        function check({ source }) {
          const path = source?.value;

          if (typeof path !== "string" || !/^\.\.?\//.test(path)) {
            return;
          }

          if (/^\.\.\/\.\.(?:\/|$)/.test(posix.normalize(path))) {
            context.report({ node: source, messageId: "deep" });
          }
        }

        return {
          ImportDeclaration: check,
          ExportNamedDeclaration: check,
          ExportAllDeclaration: check,
          ImportExpression: check,
          TSImportType: check,
        };
      },
    },
    "max-unseparated-statements": {
      meta: {
        type: "suggestion",
        schema: [],
        messages: {
          split: "Семь стейтментов подряд без пустой строки: разделить код на логические группы",
        },
      },
      create(context) {
        const source = context.sourceCode;

        function check(statements) {
          let count = 0;
          let previous;

          for (const statement of statements) {
            if (statement.type === "ImportDeclaration") {
              count = 0;
              previous = undefined;
              continue;
            }

            const gap = previous && source.text.slice(previous.range[1], statement.range[0]);

            count = !previous || /\n[\t ]*\r?\n/.test(gap) ? 1 : count + 1;
            previous = statement;

            if (count === 7) {
              context.report({ node: statement, messageId: "split" });
            }
          }
        }

        return {
          Program: (node) => check(node.body),
          BlockStatement: (node) => check(node.body),
          StaticBlock: (node) => check(node.body),
          SwitchCase: (node) => check(node.consequent),
        };
      },
    },
    "module-boundaries": {
      meta: {
        type: "problem",
        schema: [],
        messages: {
          environment: "Файл модуля должен иметь суффикс .server, .shared, .ui или .browser",
          sql: "Сырой SQL оставлять модулю postgres и миграциям",
        },
      },
      create(context) {
        const filename = context.filename ?? context.getFilename();

        const needsEnvironment = /\/src\/(?:modules|presentation|domain|data|use-cases)\//.test(
          filename,
        );

        if (filename.endsWith(".test.ts") || !needsEnvironment) {
          return {};
        }

        const isPostgresPool = filename.endsWith("/src/modules/postgres/pool.server.ts");
        const isServer = /\.server\.tsx?$/.test(filename);

        const checkEnvironment = (node) => {
          if (!/\.(?:shared\.ts|(?:server|ui|browser)\.tsx?)$/.test(filename)) {
            context.report({ node, messageId: "environment" });
          }
        };

        return {
          Program: checkEnvironment,
          ImportDeclaration(node) {
            if (
              node.source.value === "drizzle-orm" &&
              node.specifiers.some((item) => item.imported?.name === "sql")
            ) {
              context.report({ node, messageId: "sql" });
            }

            if (node.source.value === "pg" && !isPostgresPool) {
              context.report({ node, messageId: "sql" });
            }

            if (["postgres", "node:child_process"].includes(node.source.value)) {
              context.report({ node, messageId: "sql" });
            }
          },
          MemberExpression(node) {
            if (!isServer || !["execute", "query", "$client"].includes(node.property.name)) {
              return;
            }

            if (
              isPostgresPool &&
              node.property.name === "query" &&
              node.object?.type === "Identifier" &&
              node.object.name === "pool"
            ) {
              return;
            }

            if (
              filename.endsWith("/src/modules/postgres/transaction.server.ts") &&
              node.property.name === "execute" &&
              node.parent?.type === "CallExpression" &&
              node.parent.callee === node &&
              node.parent.arguments.length === 1 &&
              node.parent.arguments[0].type === "Literal" &&
              node.parent.arguments[0].value === "show transaction_isolation"
            ) {
              return;
            }

            context.report({ node, messageId: "sql" });
          },
        };
      },
    },
  },
};
