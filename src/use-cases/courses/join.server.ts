import type { JoinParticipation } from "../../domain/courses/course.shared.ts";
import { inTransaction, type Db } from "../../modules/postgres/public.server.ts";
import {
  findCourseForUpdate,
  insertMember,
  isMemberGroupForeignKeyError,
} from "../../data/courses/queries.server.ts";

// Вход для доверенной серверной сборки. Публичное вступление потребует проверки приглашения (#6).
export async function joinCourse(
  db: Db,
  courseId: bigint,
  userId: bigint,
  participation: JoinParticipation,
  now: () => Date,
) {
  try {
    return await inTransaction(db, async (tx) => {
      if (!(await findCourseForUpdate(tx, courseId))) {
        return "NOT_FOUND";
      }

      const inserted = await insertMember(tx, courseId, userId, participation, {
        createdAt: now(),
        createdBy: userId,
      });

      return inserted.success ? "JOINED" : inserted.error.code;
    });
  } catch (error) {
    if (participation.role === "student" && isMemberGroupForeignKeyError(error)) {
      return "ROSTER_CHANGED";
    }

    throw error;
  }
}
