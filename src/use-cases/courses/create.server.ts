import type { Settings } from "@/domain/courses/course.shared.ts";
import { inTransaction } from "@/use-cases/support/transaction.server.ts";
import type { Db } from "@/modules/postgres/public.server.ts";
import * as data from "@/data/courses/queries.server.ts";

export function createCourse(db: Db, now: () => Date, userId: bigint, input: Settings) {
  return inTransaction(db, async (tx) => {
    const creation = { createdAt: now(), createdBy: userId };
    const courseId = await data.insertCourse(tx, input, creation);
    const owner = await data.insertMember(tx, courseId, userId, { role: "owner" }, creation);

    if (!owner.success) {
      throw new Error(`Неожиданный конфликт участия владельца для курса ${courseId}`);
    }

    await data.insertGroup(tx, courseId, "Подгруппа 1", creation);

    return courseId;
  });
}
