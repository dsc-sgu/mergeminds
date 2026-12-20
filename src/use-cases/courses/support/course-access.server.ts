import type { ActiveStatus } from "../../../domain/courses/course.shared.ts";
import {
  inTransaction,
  type Db,
  type Transaction,
} from "../../../modules/postgres/public.server.ts";
import type { CreationAudit, UpdateAudit } from "../../../data/audit.server.ts";
import * as data from "../../../data/courses/queries.server.ts";

export type CourseAccessError = "NOT_FOUND" | "FORBIDDEN";
export type WithCourseForUpdate = ReturnType<typeof createCourseUpdater>;

type CourseMutationContext = {
  tx: Transaction;
  course: { id: bigint; name: string; status: ActiveStatus; version: number };
  creation: CreationAudit;
  update: UpdateAudit;
};

export function createCourseUpdater(db: Db, now: () => Date) {
  return function withCourseForUpdate<T>(
    courseId: bigint,
    userId: bigint,
    minRole: "teacher" | "owner",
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
