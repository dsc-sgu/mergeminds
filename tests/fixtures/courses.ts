import { sql } from "drizzle-orm";
import type { User } from "../../src/domain/auth/user.shared.ts";
import type { RouterClient } from "@orpc/server";
import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import { RPCHandler } from "@orpc/server/fetch";
import type { RequestContext } from "../../src/app/request-context.server.ts";
import { isolatedDatabase, rollbackTest as runWithRollback } from "../helpers/database";
import { api } from "../../src/app/api.server.ts";
import { createContext } from "../../src/app/create-context.server.ts";
import { seedUsers } from "../../src/use-cases/auth/seed-users.server.ts";
import type { Db } from "../../src/modules/postgres/public.server.ts";

// Вложенные юзкейсы читают курс и состав в снимке внешней транзакции.
export const rollbackTest = (run: Parameters<typeof runWithRollback>[0]) =>
  runWithRollback(run, "repeatable read");

export const now = () => new Date("2026-10-10");
const handler = new RPCHandler<RequestContext>(api);

export const settings = { name: " Курс ", description: " текст ", emoji: "📚" } as const;

export async function setup(db: Db, currentTime = now) {
  await seedUsers(db, currentTime());
  const context = await createContext({
    db,
    now: currentTime,
    isProduction: false,
    requestUrl: "http://localhost",
    cookies: { getCookie: () => undefined, setCookie: () => {} },
  });
  const users: User[] = await context.auth.listUsers();

  function client(index: number) {
    const link = new RPCLink({
      url: "http://localhost/rpc",
      fetch: async (request) => {
        const { response } = await handler.handle(request, {
          prefix: "/rpc",
          context: { ...context, user: users[index] ?? null },
        });

        return response ?? new Response(null, { status: 404 });
      },
    });
    const router: RouterClient<typeof api> = createORPCClient(link);

    return router.courses;
  }

  return { client, owner: client(0), other: client(1), guest: client(-1), users };
}

export async function setupCourse(db: Db) {
  const clients = await setup(db);
  const courseId = await clients.owner.create(settings);

  return { ...clients, courseId };
}

export async function setupCourseWithThreeUsers(db: Db) {
  await db.execute(
    sql`insert into users(full_name,email,created_at,updated_at) values ('Мария Смирнова','another@example.test',now(),now())`,
  );

  const { client, owner, other, users, courseId } = await setupCourse(db);

  return { owner, other, third: client(2), users, courseId };
}

export async function withDatabase(
  run: (database: Awaited<ReturnType<typeof isolatedDatabase>>) => Promise<void>,
) {
  const database = await isolatedDatabase("courses");

  try {
    await run(database);
  } finally {
    await database.close();
  }
}
