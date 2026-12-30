import { err, type Result, type ResultError, type Failure } from "@/domain/result.shared.ts";
import type { ActiveStatus } from "@/domain/courses/course.shared.ts";
import { inResultTransaction } from "@/use-cases/support/result-transaction.server.ts";
import type { Db, Transaction } from "@/modules/postgres/public.server.ts";
import type { CreationAudit, UpdateAudit } from "@/data/audit.server.ts";
import * as data from "@/data/courses/queries.server.ts";

export type CourseAccessError = { code: "NOT_FOUND" | "FORBIDDEN" };
export type WithCourseForUpdate = ReturnType<typeof createCourseUpdater>;

type CourseMutationContext = {
  tx: Transaction;
  course: { id: bigint; name: string; status: ActiveStatus; version: number };
  creation: CreationAudit;
  update: UpdateAudit;
};

export function createCourseUpdater(db: Db, now: () => Date) {
  return function withCourseForUpdate<R extends Result<unknown, ResultError>>(
    courseId: bigint,
    userId: bigint,
    minRole: "teacher" | "owner",
    run: (context: CourseMutationContext) => Promise<R>,
  ): Promise<R | Failure<CourseAccessError>> {
    return inResultTransaction(db, async (tx): Promise<R | Failure<CourseAccessError>> => {
      const course = await data.findCourseForUpdate(tx, courseId);

      if (!course || course.status === "deleted") {
        return err({ code: "NOT_FOUND" });
      }

      const member = await data.findMembership(tx, courseId, userId);

      if (!member) {
        return err({ code: "FORBIDDEN" });
      }

      const allowed = member.role === "owner" || member.role === minRole;

      if (!allowed) {
        return err({ code: "FORBIDDEN" });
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
