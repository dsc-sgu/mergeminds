import { lockStudentSelection, type SelectedStudent } from "./support/student-selection.server.ts";
import { err, ok, type Result } from "@/modules/result/public.shared.ts";
import type { WithCourseForUpdate, CourseAccessError } from "./support/course-access.server.ts";
import * as data from "@/data/courses/queries.server.ts";

export async function moveStudents(
  withCourse: WithCourseForUpdate,
  userId: bigint,
  input: { courseId: bigint; students: SelectedStudent[]; targetGroupId: bigint },
): Promise<Result<void, CourseAccessError | { code: "ROSTER_CHANGED" }>> {
  const { courseId, students, targetGroupId } = input;

  try {
    return await withCourse(courseId, userId, "teacher", async ({ tx, update }) => {
      if (!(await lockStudentSelection(tx, courseId, students))) {
        return err({ code: "ROSTER_CHANGED" });
      }

      for (const student of students) {
        if (student.groupId === targetGroupId) {
          continue;
        }

        const saved = await data.moveStudent(
          tx,
          student.id,
          student.version,
          targetGroupId,
          update,
        );

        if (!saved.success) {
          return err({ code: "ROSTER_CHANGED" });
        }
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
