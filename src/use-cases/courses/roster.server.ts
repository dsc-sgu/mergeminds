import { inTransaction, type Db } from "../../modules/postgres/public.server.ts";
import * as data from "../../data/courses/queries.server.ts";

export function getCourseRoster(db: Db, userId: bigint, courseId: bigint) {
  return inTransaction(
    db,
    async (tx) => {
      const row = await data.findCourseWithMembership(tx, courseId, userId);

      if (!row || row.course.status === "deleted") {
        return "NOT_FOUND" as const;
      }

      if (!row.member || row.member.role === "student") {
        return "FORBIDDEN" as const;
      }

      return data.readRoster(tx, courseId);
    },
    { isolationLevel: "repeatable read", readOnly: true },
  );
}
