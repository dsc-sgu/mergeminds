import { err, ok, type Result } from "@/domain/result.shared.ts";
import type { JoinParticipation } from "@/domain/courses/course.shared.ts";
import { inResultTransaction } from "@/use-cases/support/result-transaction.server.ts";
import type { Db } from "@/modules/postgres/public.server.ts";
import {
  findCourseForUpdate,
  insertMember,
  isMemberGroupForeignKeyError,
} from "@/data/courses/queries.server.ts";

// Вход для доверенной серверной сборки. Публичное вступление потребует проверки приглашения (#6).
export async function joinCourse(
  db: Db,
  courseId: bigint,
  userId: bigint,
  participation: JoinParticipation,
  now: () => Date,
): Promise<Result<void, { code: "NOT_FOUND" | "ALREADY_MEMBER" | "ROSTER_CHANGED" }>> {
  try {
    return await inResultTransaction(db, async (tx) => {
      if (!(await findCourseForUpdate(tx, courseId))) {
        return err({ code: "NOT_FOUND" });
      }

      const inserted = await insertMember(tx, courseId, userId, participation, {
        createdAt: now(),
        createdBy: userId,
      });

      return inserted.success ? ok() : inserted;
    });
  } catch (error) {
    if (participation.role === "student" && isMemberGroupForeignKeyError(error)) {
      return err({ code: "ROSTER_CHANGED" });
    }

    throw error;
  }
}
