import type {
  OkResult,
  RenameGroupError,
  RenameGroupInput,
} from "../../domain/courses/course.shared.ts";
import type { WithCourseForUpdate } from "../../domain/courses/course-update.server.ts";
import type { Transaction } from "../../modules/postgres/public.server.ts";
import type { UpdateAudit } from "../../data/audit.server.ts";
import * as data from "../../data/courses/queries.server.ts";

export async function renameGroup(
  withCourse: WithCourseForUpdate<{ tx: Transaction; update: UpdateAudit }>,
  userId: bigint,
  input: RenameGroupInput,
): Promise<OkResult | RenameGroupError> {
  try {
    return await withCourse(input.courseId, userId, "teacher", async ({ tx, update }) => {
      const group = await data.findGroup(tx, input.courseId, input.groupId);

      if (!group) {
        return "ROSTER_CHANGED";
      }

      if (group.name !== input.name) {
        await data.renameGroup(tx, input.courseId, group.id, input.name, update);
      }

      return { ok: true };
    });
  } catch (error) {
    if (data.isGroupNameConflictError(error)) {
      return "GROUP_EXISTS";
    }

    throw error;
  }
}
