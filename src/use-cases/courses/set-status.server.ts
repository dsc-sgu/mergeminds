import { err, ok, type Result } from "../../domain/result.shared.ts";
import type { ActiveStatus } from "../../domain/courses/course.shared.ts";
import type { WithCourseForUpdate, CourseAccessError } from "./support/course-access.server.ts";
import * as data from "../../data/courses/queries.server.ts";

export function setStatus(
  withCourse: WithCourseForUpdate,
  userId: bigint,
  input: { courseId: bigint; status: ActiveStatus; expectedVersion: number },
): Promise<
  Result<{ version: number }, CourseAccessError | { code: "STALE_COURSE" | "HAS_STUDENTS" }>
> {
  return withCourse(input.courseId, userId, "teacher", async ({ tx, course, update }) => {
    if (input.status === course.status) {
      return input.expectedVersion === course.version
        ? ok({ version: course.version })
        : err({ code: "STALE_COURSE" });
    }

    if (input.status === "draft" && (await data.hasStudents(tx, input.courseId))) {
      return err({ code: "HAS_STUDENTS" });
    }

    const updated = await data.setStatus(
      tx,
      input.courseId,
      input.expectedVersion,
      input.status,
      update,
    );

    return updated.success ? updated : err({ code: "STALE_COURSE" });
  });
}
