import type {
  OkResult,
  RemoveStudentsError,
  RemoveStudentsInput,
} from "../../domain/courses/course.shared.ts";
import type { WithCourseForUpdate } from "../../domain/courses/course-update.server.ts";
import type { Transaction } from "../../modules/postgres/public.server.ts";
import * as data from "../../data/courses/queries.server.ts";

export function removeStudents(
  withCourse: WithCourseForUpdate<{ tx: Transaction }>,
  userId: bigint,
  input: RemoveStudentsInput,
): Promise<OkResult | RemoveStudentsError> {
  return withCourse(input.courseId, userId, "teacher", async ({ tx }) => {
    const membershipIds = input.students.map((s) => s.id);
    const rows = await data.selectedStudents(tx, input.courseId, membershipIds);
    const current = new Map(rows.map((row) => [row.id, row.groupId]));

    if (
      rows.length !== membershipIds.length ||
      input.students.some((s) => current.get(s.id) !== s.groupId)
    ) {
      return "ROSTER_CHANGED";
    }

    await data.removeMembers(tx, membershipIds);

    return { ok: true };
  });
}
