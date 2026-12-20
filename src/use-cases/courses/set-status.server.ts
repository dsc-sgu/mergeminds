import type {
  SetStatusError,
  SetStatusInput,
  VersionResult,
} from "../../domain/courses/course.shared.ts";
import type {
  LockedCourse,
  WithCourseForUpdate,
} from "../../domain/courses/course-update.server.ts";
import type { Transaction } from "../../modules/postgres/public.server.ts";
import type { UpdateAudit } from "../../data/audit.server.ts";
import * as data from "../../data/courses/queries.server.ts";

export function setStatus(
  withCourse: WithCourseForUpdate<{ tx: Transaction; course: LockedCourse; update: UpdateAudit }>,
  userId: bigint,
  input: SetStatusInput,
): Promise<VersionResult | SetStatusError> {
  return withCourse(input.courseId, userId, "teacher", async ({ tx, course, update }) => {
    if (input.status === course.status) {
      return input.expectedVersion === course.version
        ? { version: course.version }
        : "STALE_COURSE";
    }

    if (input.status === "draft" && (await data.hasStudents(tx, input.courseId))) {
      return "HAS_STUDENTS";
    }

    const updated = await data.setStatus(
      tx,
      input.courseId,
      input.expectedVersion,
      input.status,
      update,
    );

    return updated.success ? { version: updated.version } : "STALE_COURSE";
  });
}
