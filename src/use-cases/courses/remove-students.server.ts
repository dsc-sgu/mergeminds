import { lockStudentSelection, type SelectedStudent } from "./support/student-selection.server.ts";
import { err, ok, type Result } from "@/modules/result/public.shared.ts";
import type { WithCourseForUpdate, CourseAccessError } from "./support/course-access.server.ts";
import * as data from "@/data/courses/queries.server.ts";

export function removeStudents(
  withCourse: WithCourseForUpdate,
  userId: bigint,
  input: { courseId: bigint; students: SelectedStudent[] },
): Promise<Result<void, CourseAccessError | { code: "ROSTER_CHANGED" }>> {
  return withCourse(input.courseId, userId, "teacher", async ({ tx }) => {
    if (!(await lockStudentSelection(tx, input.courseId, input.students))) {
      return err({ code: "ROSTER_CHANGED" });
    }

    await data.removeMembers(
      tx,
      input.students.map((s) => s.id),
    );

    return ok();
  });
}
