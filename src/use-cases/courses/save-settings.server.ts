import { err, type Result } from "../../domain/result.shared.ts";
import type { Settings } from "../../domain/courses/course.shared.ts";
import type { WithCourseForUpdate, CourseAccessError } from "./support/course-access.server.ts";
import * as data from "../../data/courses/queries.server.ts";

export function saveSettings(
  withCourse: WithCourseForUpdate,
  userId: bigint,
  input: { courseId: bigint; settings: Settings; expectedVersion: number },
): Promise<Result<{ version: number }, CourseAccessError | { code: "STALE_COURSE" }>> {
  return withCourse(input.courseId, userId, "teacher", async ({ tx, update }) => {
    const updated = await data.saveSettings(
      tx,
      input.courseId,
      input.expectedVersion,
      input.settings,
      update,
    );

    return updated.success ? updated : err({ code: "STALE_COURSE" });
  });
}
