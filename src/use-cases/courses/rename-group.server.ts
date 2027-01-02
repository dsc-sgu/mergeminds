import { err, ok, type Result } from "@/modules/result/public.shared.ts";
import type { WithCourseForUpdate, CourseAccessError } from "./support/course-access.server.ts";
import * as data from "@/data/courses/queries.server.ts";

export async function renameGroup(
  withCourse: WithCourseForUpdate,
  userId: bigint,
  input: { courseId: bigint; expectedVersion: number; groupId: bigint; name: string },
): Promise<Result<void, CourseAccessError | { code: "ROSTER_CHANGED" | "GROUP_EXISTS" }>> {
  try {
    return await withCourse(input.courseId, userId, "teacher", async ({ tx, update }) => {
      const group = await data.findGroupForUpdate(tx, input.courseId, input.groupId);

      if (!group || group.version !== input.expectedVersion) {
        return err({ code: "ROSTER_CHANGED" });
      }

      if (group.name !== input.name) {
        const saved = await data.renameGroup(
          tx,
          group.id,
          input.expectedVersion,
          input.name,
          update,
        );

        if (!saved.success) {
          return err({ code: "ROSTER_CHANGED" });
        }
      }

      return ok();
    });
  } catch (error) {
    if (data.isGroupNameConflictError(error)) {
      return err({ code: "GROUP_EXISTS" });
    }

    throw error;
  }
}
