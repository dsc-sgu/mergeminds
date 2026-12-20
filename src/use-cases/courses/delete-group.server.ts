import type {
  DeleteGroupError,
  DeleteGroupInput,
  OkResult,
} from "../../domain/courses/course.shared.ts";
import type { WithCourseForUpdate } from "../../domain/courses/course-update.server.ts";
import type { Transaction } from "../../modules/postgres/public.server.ts";
import * as data from "../../data/courses/queries.server.ts";

export function deleteGroup(
  withCourse: WithCourseForUpdate<{ tx: Transaction }>,
  userId: bigint,
  input: DeleteGroupInput,
): Promise<OkResult | DeleteGroupError> {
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
