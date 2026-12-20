import type {
  OkResult,
  RemoveTeacherError,
  RemoveTeacherInput,
} from "../../domain/courses/course.shared.ts";
import type { WithCourseForUpdate } from "../../domain/courses/course-update.server.ts";
import type { Transaction } from "../../modules/postgres/public.server.ts";
import * as data from "../../data/courses/queries.server.ts";

export function removeTeacher(
  withCourse: WithCourseForUpdate<{ tx: Transaction }>,
  userId: bigint,
  input: RemoveTeacherInput,
): Promise<OkResult | RemoveTeacherError> {
  return withCourse(input.courseId, userId, "owner", async ({ tx }) => {
    const removed = await data.removeTeacher(tx, input.courseId, input.membershipId);

    return removed.length ? { ok: true } : "ROSTER_CHANGED";
  });
}
