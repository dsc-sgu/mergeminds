import { err, ok } from "@/domain/result.shared.ts";
import { inResultTransaction } from "@/use-cases/support/result-transaction.server.ts";
import type { Db } from "@/modules/postgres/public.server.ts";
import * as data from "@/data/courses/queries.server.ts";

export function getCourse(db: Db, userId: bigint, courseId: bigint) {
  return inResultTransaction(
    db,
    async (tx) => {
      const row = await data.findCourseWithMembership(tx, courseId, userId);

      if (!row || row.course.status === "deleted") {
        return err({ code: "NOT_FOUND" });
      }

      if (!row.member) {
        return err({ code: "FORBIDDEN" });
      }

      const { name, emoji, status, description, version } = row.course;
      const { role } = row.member;
      const common = { id: courseId, name, emoji };

      if (role === "student") {
        if (status === "draft") {
          return ok({ ...common, role, status });
        }

        return ok({ ...common, role, status, description });
      }

      return ok({
        ...common,
        role,
        status,
        description,
        version,
        hasStudents: await data.hasStudents(tx, courseId),
      });
    },
    { isolationLevel: "repeatable read", readOnly: true },
  );
}
