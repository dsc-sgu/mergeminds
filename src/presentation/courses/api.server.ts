import { implement, ORPCError } from "@orpc/server";
import type { User } from "../../domain/auth/user.shared.ts";
import type { CourseActions, Failure } from "../../domain/courses/course.shared.ts";
import { requireUser } from "../auth/require-user.server.ts";
import { coursesContract } from "./contract.shared.ts";

const os = implement(coursesContract).$context<{ user: User | null; courses: CourseActions }>();

function result<T extends object>(value: T | Failure) {
  if (typeof value === "string") {
    throw new ORPCError(value, {
      status: value === "FORBIDDEN" || value === "NOT_FOUND" ? undefined : 409,
    });
  }

  return value;
}

export const coursesApi = {
  list: os.list.use(requireUser).handler(({ context: c }) => c.courses.list(c.user.id)),
  create: os.create
    .use(requireUser)
    .handler(({ context: c, input }) => c.courses.create(c.user.id, input)),
  get: os.get
    .use(requireUser)
    .handler(async ({ context: c, input }) => result(await c.courses.get(c.user.id, input))),
  roster: os.roster
    .use(requireUser)
    .handler(async ({ context: c, input }) => result(await c.courses.roster(c.user.id, input))),
  change: os.change
    .use(requireUser)
    .handler(async ({ context: c, input }) =>
      result(await c.courses.change(c.user.id, input.id, input.change)),
    ),
};
