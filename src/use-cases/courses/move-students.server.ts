import { err, ok, type Result } from "../../domain/result.shared.ts";
import type { WithCourseForUpdate, CourseAccessError } from "./support/course-access.server.ts";
import * as data from "../../data/courses/queries.server.ts";

class RosterChanged extends Error {}

export async function moveStudents(
  withCourse: WithCourseForUpdate,
  userId: bigint,
  input: { courseId: bigint; students: { id: bigint; groupId: bigint }[]; targetGroupId: bigint },
): Promise<Result<{ ok: true }, CourseAccessError | "ROSTER_CHANGED">> {
  const { courseId, students, targetGroupId } = input;

  try {
    return await withCourse(courseId, userId, "teacher", async ({ tx, update }) => {
      const count = await data.moveStudents(tx, courseId, students, targetGroupId, update);

      if (count !== students.length) {
        // Откатываем и те строки, для которых исходная подгруппа совпала.
        throw new RosterChanged();
      }

      return ok({ ok: true });
    });
  } catch (error) {
    if (error instanceof RosterChanged || data.isMemberGroupForeignKeyError(error)) {
      return err("ROSTER_CHANGED");
    }

    throw error;
  }
}
