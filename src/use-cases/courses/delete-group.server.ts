import type { WithCourseForUpdate, CourseAccessError } from "./support/course-access.server.ts";
import * as data from "../../data/courses/queries.server.ts";

export function deleteGroup(
  withCourse: WithCourseForUpdate,
  userId: bigint,
  input: { courseId: bigint; groupId: bigint },
): Promise<{ ok: true } | CourseAccessError | "ROSTER_CHANGED" | "LAST_GROUP" | "HAS_STUDENTS"> {
  return withCourse(input.courseId, userId, "teacher", async ({ tx }) => {
    const group = await data.findGroup(tx, input.courseId, input.groupId);

    if (!group) {
      return "ROSTER_CHANGED";
    }

    if (!(await data.hasOtherGroup(tx, input.courseId, group.id))) {
      return "LAST_GROUP";
    }

    if (await data.hasStudents(tx, input.courseId, group.id)) {
      return "HAS_STUDENTS";
    }

    await data.deleteGroup(tx, input.courseId, group.id);

    return { ok: true };
  });
}
