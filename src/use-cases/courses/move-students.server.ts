import type { WithCourseForUpdate, CourseAccessError } from "./support/course-access.server.ts";
import * as data from "../../data/courses/queries.server.ts";

export function moveStudents(
  withCourse: WithCourseForUpdate,
  userId: bigint,
  input: { courseId: bigint; students: { id: bigint; groupId: bigint }[]; targetGroupId: bigint },
): Promise<{ ok: true } | CourseAccessError | "ROSTER_CHANGED"> {
  return withCourse(input.courseId, userId, "teacher", async ({ tx, update }) => {
    const membershipIds = input.students.map((s) => s.id);
    const rows = await data.selectedStudents(tx, input.courseId, membershipIds);
    const current = new Map(rows.map((row) => [row.id, row.groupId]));

    if (
      rows.length !== membershipIds.length ||
      input.students.some((s) => current.get(s.id) !== s.groupId)
    ) {
      return "ROSTER_CHANGED";
    }

    if (!(await data.findGroup(tx, input.courseId, input.targetGroupId))) {
      return "ROSTER_CHANGED";
    }

    await data.moveStudents(tx, membershipIds, input.targetGroupId, update);

    return { ok: true };
  });
}
