import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type { Plugin } from "vite";
import { GENERATE_PATH, MAX_STUDENTS, parseId } from "./protocol.ts";
import { isAuthorized, isDevDatabase } from "./safety.ts";

const rootOutlet = "<Outlet />";
const rpcLink = "new RPCLink({";

export function devTools(): Plugin {
  const secret = process.env.MM_DEVTOOLS_TOKEN;
  const databaseUrl = process.env.DATABASE_URL;

  return {
    name: "mm-devtools",
    enforce: "pre",
    apply(config, { command, mode }) {
      return (
        command === "serve" &&
        mode === "development" &&
        process.env.NODE_ENV !== "production" &&
        config.server?.host === "127.0.0.1" &&
        /^[a-f0-9]{64}$/.test(secret ?? "") &&
        isDevDatabase(databaseUrl)
      );
    },
    configureServer(server) {
      const generator = pathToFileURL(
        resolve(server.config.root, "devtools/generate.server.ts"),
      ).href;

      server.middlewares.use(GENERATE_PATH, (req, res) => {
        async function run() {
          const send = (status: number, body: object) => {
            res.writeHead(status, {
              "Content-Type": "application/json",
              "Cache-Control": "no-store",
            });
            res.end(JSON.stringify(body));
          };
          const token = req.headers["x-mm-devtools-token"];

          if (
            req.method !== "POST" ||
            typeof token !== "string" ||
            !secret ||
            !databaseUrl ||
            !isAuthorized(
              {
                peer: req.socket.remoteAddress,
                host: req.headers.host,
                origin: req.headers.origin,
                token,
              },
              secret,
            )
          ) {
            send(403, { code: "FORBIDDEN" });

            return;
          }

          const params = new URL(req.url ?? "/", "http://127.0.0.1").searchParams;
          const courseId = parseId(params.get("courseId"));
          const groupId = parseId(params.get("groupId"));
          const amount = Number(params.get("amount"));

          if (
            !courseId ||
            !groupId ||
            !Number.isInteger(amount) ||
            amount < 1 ||
            amount > MAX_STUDENTS
          ) {
            send(400, { code: "INVALID_INPUT" });

            return;
          }

          const session = /(?:^|;\s*)session=([A-Za-z0-9_-]+)(?:;|$)/.exec(
            req.headers.cookie ?? "",
          )?.[1];
          const module: typeof import("./generate.server.ts") = await import(generator);
          const { status, ...body } = await module.generate(
            databaseUrl,
            session,
            courseId,
            groupId,
            amount,
          );

          send(status, body);
        }

        void run().catch((error: unknown) => {
          server.config.logger.error(error instanceof Error ? error.name : "DevTools error");
          res.writeHead(500, { "Content-Type": "application/json", "Cache-Control": "no-store" });
          res.end(JSON.stringify({ code: "INTERNAL_SERVER_ERROR" }));
        });
      });
    },
    transform(code, id) {
      if (this.environment.name !== "client") {
        return;
      }

      if (id === resolve(this.environment.config.root, "src/routes/__root.tsx")) {
        if (code.split(rootOutlet).length !== 2) {
          this.error("DevTools: ожидается один Outlet в корневом маршруте");
        }

        return (
          `import { DevTools } from "/devtools/panel.browser.tsx";\n` +
          code.replace(rootOutlet, "<Outlet /><DevTools />")
        );
      }

      if (id === resolve(this.environment.config.root, "src/modules/rpc-client/client.ui.ts")) {
        if (code.split(rpcLink).length !== 2) {
          this.error("DevTools: ожидается один RPCLink в транспорте приложения");
        }

        return (
          `import { experimentFetch } from "/devtools/network.browser.ts";\n` +
          code.replace(rpcLink, "new RPCLink({ fetch: experimentFetch,")
        );
      }
    },
  };
}
