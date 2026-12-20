import { inTransaction, type Db } from "../../modules/postgres/public.server.ts";
import * as data from "../../data/courses/queries.server.ts";

export function getCourseRoster(db: Db, userId: bigint, courseId: bigint) {
  return inTransaction(db, async (tx) => {
    const row = await data.findCourseWithMembership(tx, courseId, userId);

    if (!row || row.course.status === "deleted") {
      return "NOT_FOUND" as const;
    }

    if (!row.member || row.member.role === "student") {
      return "FORBIDDEN" as const;
    }

    const roster = await data.readRoster(tx, courseId);
    // При READ COMMITTED состав мог измениться между запросами.
    const latest = await data.findCourseWithMembership(tx, courseId, userId);

    if (!latest || latest.course.status === "deleted") {
      return "NOT_FOUND" as const;
    }

    if (!latest.member || latest.member.id !== row.member.id) {
      return "FORBIDDEN" as const;
    }

    return roster;
  });
}
