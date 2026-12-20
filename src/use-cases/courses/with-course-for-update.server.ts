import type { CourseAccessError } from "../../domain/courses/course.shared.ts";
import type {
  CourseMinRole,
  CourseUpdateContext,
  WithCourseForUpdate,
} from "../../domain/courses/course-update.server.ts";
import { inTransaction, type Db, type Transaction } from "../../modules/postgres/public.server.ts";
import type { CreationAudit, UpdateAudit } from "../../data/audit.server.ts";
import * as data from "../../data/courses/queries.server.ts";

type CourseMutationContext = CourseUpdateContext<Transaction, CreationAudit, UpdateAudit>;

export function createCourseUpdater(
  db: Db,
  now: () => Date,
): WithCourseForUpdate<CourseMutationContext> {
  return function withCourseForUpdate<T>(
    courseId: bigint,
    userId: bigint,
    minRole: CourseMinRole,
    run: (context: CourseMutationContext) => Promise<T>,
  ): Promise<T | CourseAccessError> {
    return inTransaction(db, async (tx): Promise<T | CourseAccessError> => {
      const course = await data.findCourseForUpdate(tx, courseId);

      if (!course || course.status === "deleted") {
        return "NOT_FOUND";
      }

      const member = await data.findMembership(tx, courseId, userId);

      if (!member) {
        return "FORBIDDEN";
      }

      const allowed =
        minRole === "owner"
          ? member.role === "owner"
          : member.role === "owner" || member.role === "teacher";

      if (!allowed) {
        return "FORBIDDEN";
      }

      const at = now();
      const update: UpdateAudit = { updatedAt: at, updatedBy: userId };
      const creation: CreationAudit = { createdAt: at, createdBy: userId };

      return run({
        tx,
        course: { ...course, status: course.status },
        update,
        creation,
      });
    });
  };
}
