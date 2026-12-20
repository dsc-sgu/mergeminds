import type { Course, CourseAccessError } from "../../domain/courses/course.shared.ts";
import { inTransaction, type Db } from "../../modules/postgres/public.server.ts";
import * as data from "../../data/courses/queries.server.ts";

export function getCourse(
  db: Db,
  userId: bigint,
  courseId: bigint,
): Promise<Course | CourseAccessError> {
  return inTransaction(db, async (tx): Promise<Course | CourseAccessError> => {
    const row = await data.findCourseWithMembership(tx, courseId, userId);

    if (!row || row.course.status === "deleted") {
      return "NOT_FOUND";
    }

    if (!row.member) {
      return "FORBIDDEN";
    }

    const { name, emoji, status, description, version } = row.course;
    const { role } = row.member;
    const common = { id: courseId, name, emoji };

    if (role === "student") {
      return status === "draft"
        ? { ...common, role, status }
        : { ...common, role, status, description };
    }

    return {
      ...common,
      role,
      status,
      description,
      version,
      hasStudents: await data.hasStudents(tx, courseId),
    };
  });
}
