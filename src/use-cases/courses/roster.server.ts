import type { CourseAccessError, CourseRoster } from "../../domain/courses/course.shared.ts";
import { inTransaction, type Db } from "../../modules/postgres/public.server.ts";
import * as data from "../../data/courses/queries.server.ts";

export function getCourseRoster(
  db: Db,
  userId: bigint,
  courseId: bigint,
): Promise<CourseRoster | CourseAccessError> {
  return inTransaction(db, async (tx): Promise<CourseRoster | CourseAccessError> => {
    const row = await data.findCourseWithMembership(tx, courseId, userId);

    if (!row || row.course.status === "deleted") {
      return "NOT_FOUND";
    }

    if (!row.member || row.member.role === "student") {
      return "FORBIDDEN";
    }

    const roster = await data.readRoster(tx, courseId);
    // При READ COMMITTED состав мог измениться между запросами.
    const latest = await data.findCourseWithMembership(tx, courseId, userId);

    if (!latest || latest.course.status === "deleted") {
      return "NOT_FOUND";
    }

    if (!latest.member || latest.member.id !== row.member.id) {
      return "FORBIDDEN";
    }

    return roster;
  });
}
