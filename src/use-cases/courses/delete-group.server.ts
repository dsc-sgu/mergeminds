import { err, ok, type Result } from "@/modules/result/public.shared.ts";
import type { WithCourseForUpdate, CourseAccessError } from "./support/course-access.server.ts";
import * as data from "@/data/courses/queries.server.ts";

export function deleteGroup(
  withCourse: WithCourseForUpdate,
  userId: bigint,
  input: { courseId: bigint; expectedVersion: number; groupId: bigint },
): Promise<
  Result<void, CourseAccessError | { code: "ROSTER_CHANGED" | "LAST_GROUP" | "HAS_STUDENTS" }>
> {
  return withCourse(input.courseId, userId, "teacher", async ({ tx }) => {
    const group = await data.findGroupForUpdate(tx, input.courseId, input.groupId);

    if (!group || group.version !== input.expectedVersion) {
      return err({ code: "ROSTER_CHANGED" });
    }

    if (!(await data.hasOtherGroup(tx, input.courseId, group.id))) {
      return err({ code: "LAST_GROUP" });
    }

    if (await data.hasStudents(tx, input.courseId, group.id)) {
      return err({ code: "HAS_STUDENTS" });
    }

    await data.deleteGroup(tx, input.courseId, group.id);

    return ok();
  });
}
