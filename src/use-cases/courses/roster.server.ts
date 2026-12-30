import { err, ok } from "@/modules/result/public.shared.ts";
import { inTransaction } from "@/use-cases/support/transaction.server.ts";
import type { Db } from "@/modules/postgres/public.server.ts";
import * as data from "@/data/courses/queries.server.ts";

export function getCourseRoster(db: Db, userId: bigint, courseId: bigint) {
  return inTransaction(
    db,
    async (tx) => {
      const row = await data.findCourseWithMembership(tx, courseId, userId);

      if (!row || row.course.status === "deleted") {
        return err({ code: "NOT_FOUND" });
      }

      if (!row.member || row.member.role === "student") {
        return err({ code: "FORBIDDEN" });
      }

      return ok(await data.readRoster(tx, courseId));
    },
    { isolationLevel: "repeatable read", readOnly: true },
  );
}
