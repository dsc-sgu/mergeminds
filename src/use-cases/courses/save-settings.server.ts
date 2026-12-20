import type { Settings } from "../../domain/courses/course.shared.ts";
import type { WithCourseForUpdate, CourseAccessError } from "./support/course-access.server.ts";
import * as data from "../../data/courses/queries.server.ts";

export function saveSettings(
  withCourse: WithCourseForUpdate,
  userId: bigint,
  input: { courseId: bigint; settings: Settings; expectedVersion: number },
): Promise<{ version: number } | CourseAccessError | "STALE_COURSE"> {
  return withCourse(input.courseId, userId, "teacher", async ({ tx, update }) => {
    const updated = await data.saveSettings(
      tx,
      input.courseId,
      input.expectedVersion,
      input.settings,
      update,
    );

    return updated.success ? { version: updated.version } : "STALE_COURSE";
  });
}
