import { err, ok, type Result } from "@/modules/result/public.shared.ts";
import type { WithCourseForUpdate, CourseAccessError } from "./support/course-access.server.ts";
import * as data from "@/data/courses/queries.server.ts";

export async function moveStudents(
  withCourse: WithCourseForUpdate,
  userId: bigint,
  input: { courseId: bigint; students: { id: bigint; groupId: bigint }[]; targetGroupId: bigint },
): Promise<Result<void, CourseAccessError | { code: "ROSTER_CHANGED" }>> {
  const { courseId, students, targetGroupId } = input;

  try {
    return await withCourse(courseId, userId, "teacher", async ({ tx, update }) => {
      const count = await data.moveStudents(tx, courseId, students, targetGroupId, update);

      if (count !== students.length) {
        return err({ code: "ROSTER_CHANGED" });
      }

      return ok();
    });
  } catch (error) {
    if (data.isMemberGroupForeignKeyError(error)) {
      return err({ code: "ROSTER_CHANGED" });
    }

    throw error;
  }
}
