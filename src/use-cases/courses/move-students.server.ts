import type {
  MoveStudentsError,
  MoveStudentsInput,
  OkResult,
} from "../../domain/courses/course.shared.ts";
import type { WithCourseForUpdate } from "../../domain/courses/course-update.server.ts";
import type { Transaction } from "../../modules/postgres/public.server.ts";
import type { UpdateAudit } from "../../data/audit.server.ts";
import * as data from "../../data/courses/queries.server.ts";

export function moveStudents(
  withCourse: WithCourseForUpdate<{ tx: Transaction; update: UpdateAudit }>,
  userId: bigint,
  input: MoveStudentsInput,
): Promise<OkResult | MoveStudentsError> {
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
