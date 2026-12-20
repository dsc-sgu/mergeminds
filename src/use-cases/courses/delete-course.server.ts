import type {
  DeleteCourseError,
  DeleteCourseInput,
  VersionResult,
} from "../../domain/courses/course.shared.ts";
import type {
  LockedCourse,
  WithCourseForUpdate,
} from "../../domain/courses/course-update.server.ts";
import type { Transaction } from "../../modules/postgres/public.server.ts";
import type { UpdateAudit } from "../../data/audit.server.ts";
import * as data from "../../data/courses/queries.server.ts";

export function deleteCourse(
  withCourse: WithCourseForUpdate<{ tx: Transaction; course: LockedCourse; update: UpdateAudit }>,
  userId: bigint,
  input: DeleteCourseInput,
): Promise<VersionResult | DeleteCourseError> {
  return withCourse(input.courseId, userId, "owner", async ({ tx, course, update }) => {
    if (input.name.toLowerCase() !== course.name.toLowerCase()) {
      return "NAME_CHANGED";
    }

    const updated = await data.markDeleted(tx, input.courseId, input.expectedVersion, update);

    return updated.success ? { version: updated.version } : "STALE_COURSE";
  });
}
