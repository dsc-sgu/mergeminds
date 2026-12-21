import { inTransaction, type Db } from "../../modules/postgres/public.server.ts";
import * as data from "../../data/courses/queries.server.ts";

export function getCourse(db: Db, userId: bigint, courseId: bigint) {
  return inTransaction(
    db,
    async (tx) => {
      const row = await data.findCourseWithMembership(tx, courseId, userId);

      if (!row || row.course.status === "deleted") {
        return "NOT_FOUND" as const;
      }

      if (!row.member) {
        return "FORBIDDEN" as const;
      }

      const { name, emoji, status, description, version } = row.course;
      const { role } = row.member;
      const common = { id: courseId, name, emoji };

      if (role === "student") {
        if (status === "draft") {
          return { ...common, role, status } as const;
        }

        return { ...common, role, status, description } as const;
      }

      return {
        ...common,
        role,
        status,
        description,
        version,
        hasStudents: await data.hasStudents(tx, courseId),
      };
    },
    { isolationLevel: "repeatable read", readOnly: true },
  );
}
