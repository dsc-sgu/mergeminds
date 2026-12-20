import type { WithCourseForUpdate, CourseAccessError } from "./support/course-access.server.ts";
import * as data from "../../data/courses/queries.server.ts";

export function deleteCourse(
  withCourse: WithCourseForUpdate,
  userId: bigint,
  input: { courseId: bigint; name: string; expectedVersion: number },
): Promise<{ version: number } | CourseAccessError | "NAME_CHANGED" | "STALE_COURSE"> {
  return withCourse(input.courseId, userId, "owner", async ({ tx, course, update }) => {
    if (input.name.toLowerCase() !== course.name.toLowerCase()) {
      return "NAME_CHANGED";
    }

    const updated = await data.markDeleted(tx, input.courseId, input.expectedVersion, update);

    return updated.success ? { version: updated.version } : "STALE_COURSE";
  });
}
