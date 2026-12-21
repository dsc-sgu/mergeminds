import { err, ok, type Result } from "../../domain/result.shared.ts";
import type { WithCourseForUpdate, CourseAccessError } from "./support/course-access.server.ts";
import * as data from "../../data/courses/queries.server.ts";

export async function renameGroup(
  withCourse: WithCourseForUpdate,
  userId: bigint,
  input: { courseId: bigint; groupId: bigint; name: string },
): Promise<Result<{ ok: true }, CourseAccessError | "ROSTER_CHANGED" | "GROUP_EXISTS">> {
  try {
    return await withCourse(input.courseId, userId, "teacher", async ({ tx, update }) => {
      const group = await data.findGroup(tx, input.courseId, input.groupId);

      if (!group) {
        return err("ROSTER_CHANGED");
      }

      if (group.name !== input.name) {
        await data.renameGroup(tx, input.courseId, group.id, input.name, update);
      }

      return ok({ ok: true });
    });
  } catch (error) {
    if (data.isGroupNameConflictError(error)) {
      return err("GROUP_EXISTS");
    }

    throw error;
  }
}
