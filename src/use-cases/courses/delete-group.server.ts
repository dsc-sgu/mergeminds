import { err, ok, type Result } from "../../domain/result.shared.ts";
import type { WithCourseForUpdate, CourseAccessError } from "./support/course-access.server.ts";
import * as data from "../../data/courses/queries.server.ts";

export function deleteGroup(
  withCourse: WithCourseForUpdate,
  userId: bigint,
  input: { courseId: bigint; groupId: bigint },
): Promise<
  Result<{ ok: true }, CourseAccessError | "ROSTER_CHANGED" | "LAST_GROUP" | "HAS_STUDENTS">
> {
  return withCourse(input.courseId, userId, "teacher", async ({ tx }) => {
    const group = await data.findGroup(tx, input.courseId, input.groupId);

    if (!group) {
      return err("ROSTER_CHANGED");
    }

    if (!(await data.hasOtherGroup(tx, input.courseId, group.id))) {
      return err("LAST_GROUP");
    }

    if (await data.hasStudents(tx, input.courseId, group.id)) {
      return err("HAS_STUDENTS");
    }

    await data.deleteGroup(tx, input.courseId, group.id);

    return ok({ ok: true });
  });
}
