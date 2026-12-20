import { implement } from "@orpc/server";
import type { User } from "../../domain/auth/user.shared.ts";
import type { CourseActions } from "../../domain/courses/course.shared.ts";
import { requireUser } from "../auth/require-user.server.ts";
import { coursesContract } from "./contract.shared.ts";

const os = implement(coursesContract).$context<{ user: User | null; courses: CourseActions }>();

function unwrap<R extends object | string>(
  value: R,
  errors: Record<Extract<R, string>, () => unknown>,
): Exclude<R, string> {
  if (typeof value === "string") {
    throw errors[value as Extract<R, string>]();
  }

  return value as Exclude<R, string>;
}

export const coursesApi = {
  list: os.list.use(requireUser).handler(({ context: c }) => c.courses.list(c.user.id)),
  create: os.create
    .use(requireUser)
    .handler(({ context: c, input }) => c.courses.create(c.user.id, input)),
  get: os.get
    .use(requireUser)
    .handler(async ({ context: c, input, errors }) =>
      unwrap(await c.courses.get(c.user.id, input), errors),
    ),
  roster: os.roster
    .use(requireUser)
    .handler(async ({ context: c, input, errors }) =>
      unwrap(await c.courses.roster(c.user.id, input), errors),
    ),
  saveSettings: os.saveSettings
    .use(requireUser)
    .handler(async ({ context: c, input, errors }) =>
      unwrap(await c.courses.saveSettings(c.user.id, input), errors),
    ),
  setStatus: os.setStatus
    .use(requireUser)
    .handler(async ({ context: c, input, errors }) =>
      unwrap(await c.courses.setStatus(c.user.id, input), errors),
    ),
  deleteCourse: os.deleteCourse
    .use(requireUser)
    .handler(async ({ context: c, input, errors }) =>
      unwrap(await c.courses.deleteCourse(c.user.id, input), errors),
    ),
  addGroup: os.addGroup
    .use(requireUser)
    .handler(async ({ context: c, input, errors }) =>
      unwrap(await c.courses.addGroup(c.user.id, input), errors),
    ),
  renameGroup: os.renameGroup
    .use(requireUser)
    .handler(async ({ context: c, input, errors }) =>
      unwrap(await c.courses.renameGroup(c.user.id, input), errors),
    ),
  deleteGroup: os.deleteGroup
    .use(requireUser)
    .handler(async ({ context: c, input, errors }) =>
      unwrap(await c.courses.deleteGroup(c.user.id, input), errors),
    ),
  removeTeacher: os.removeTeacher
    .use(requireUser)
    .handler(async ({ context: c, input, errors }) =>
      unwrap(await c.courses.removeTeacher(c.user.id, input), errors),
    ),
  moveStudents: os.moveStudents
    .use(requireUser)
    .handler(async ({ context: c, input, errors }) =>
      unwrap(await c.courses.moveStudents(c.user.id, input), errors),
    ),
  removeStudents: os.removeStudents
    .use(requireUser)
    .handler(async ({ context: c, input, errors }) =>
      unwrap(await c.courses.removeStudents(c.user.id, input), errors),
    ),
};
