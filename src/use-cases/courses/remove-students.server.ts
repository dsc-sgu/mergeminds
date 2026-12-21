import { err, ok, type Result } from "../../domain/result.shared.ts";
import type { WithCourseForUpdate, CourseAccessError } from "./support/course-access.server.ts";
import * as data from "../../data/courses/queries.server.ts";

export function removeStudents(
  withCourse: WithCourseForUpdate,
  userId: bigint,
  input: { courseId: bigint; students: { id: bigint; groupId: bigint }[] },
): Promise<Result<{ ok: true }, CourseAccessError | "ROSTER_CHANGED">> {
  return withCourse(input.courseId, userId, "teacher", async ({ tx }) => {
    const membershipIds = input.students.map((s) => s.id);
    const rows = await data.selectedStudents(tx, input.courseId, membershipIds);
    const current = new Map(rows.map((row) => [row.id, row.groupId]));

    if (
      rows.length !== membershipIds.length ||
      input.students.some((s) => current.get(s.id) !== s.groupId)
    ) {
      return err("ROSTER_CHANGED");
    }

    await data.removeMembers(tx, membershipIds);

    return ok({ ok: true });
  });
}
