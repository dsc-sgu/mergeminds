import { createServer, type Server } from "node:http";
import { once } from "node:events";
import { implement } from "@orpc/server";
import { RPCHandler } from "@orpc/server/node";
import { oc } from "@orpc/contract";
import { z } from "zod";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { createQueryClient } from "@/modules/query-client/public.ui.ts";
import { createRpcClient } from "./public.ui.ts";

const contract = {
  get: oc.input(z.object({ id: z.number() })).output(z.object({ name: z.string() })),
};

async function startServer(handler: RPCHandler<Record<string, never>>) {
  const server = createServer(async (request, response) => {
    const { matched } = await handler.handle(request, response, { prefix: "/rpc" });

    if (!matched) {
      response.writeHead(404).end();
    }
  });

  onTestFinished(() => stopServer(server));
  server.listen(0, "127.0.0.1");
  await once(server, "listening");

  const address = server.address();

  if (!address || typeof address === "string") {
    throw new Error("HTTP-сервер не получил порт");
  }

  vi.stubGlobal("window", { location: { origin: `http://127.0.0.1:${address.port}` } });
}

async function stopServer(server: Server) {
  vi.unstubAllGlobals();

  if (server.listening) {
    server.closeAllConnections();
    await server[Symbol.asyncDispose]();
  }
}

describe("rpc-client", () => {
  it("клиент модуля вызывает свою процедуру по HTTP", async () => {
    const os = implement(contract);
    const handler = new RPCHandler({
      courses: { get: os.get.handler(({ input }) => ({ name: `Курс ${input.id}` })) },
      tasks: { get: os.get.handler(({ input }) => ({ name: `Задание ${input.id}` })) },
    });

    await startServer(handler);

    const courses = createRpcClient<typeof contract>("courses");
    const tasks = createRpcClient<typeof contract>("tasks");

    expect(await courses.get.call({ id: 1 })).toEqual({ name: "Курс 1" });
    expect(await tasks.get.call({ id: 1 })).toEqual({ name: "Задание 1" });
  });

  it("клиенты модулей разделяют кэш и сохраняют ключ одинакового запроса", () => {
    const courses = createRpcClient<typeof contract>("courses");
    const tasks = createRpcClient<typeof contract>("tasks");
    const course = courses.get.queryOptions({ input: { id: 1 } });
    const task = tasks.get.queryOptions({ input: { id: 1 } });
    const queryClient = createQueryClient();

    try {
      queryClient.setQueryData(course.queryKey, { name: "Курс 1" });
      queryClient.setQueryData(task.queryKey, { name: "Задание 1" });

      expect(queryClient.getQueryData(course.queryKey)).toEqual({ name: "Курс 1" });
      expect(queryClient.getQueryData(task.queryKey)).toEqual({ name: "Задание 1" });
      expect(courses.get.queryOptions({ input: { id: 1 } }).queryKey).toEqual(course.queryKey);
    } finally {
      queryClient.clear();
    }
  });
});
