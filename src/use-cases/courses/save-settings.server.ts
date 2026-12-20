import type {
  SaveSettingsError,
  SaveSettingsInput,
  VersionResult,
} from "../../domain/courses/course.shared.ts";
import type { WithCourseForUpdate } from "../../domain/courses/course-update.server.ts";
import type { Transaction } from "../../modules/postgres/public.server.ts";
import type { UpdateAudit } from "../../data/audit.server.ts";
import * as data from "../../data/courses/queries.server.ts";

export function saveSettings(
  withCourse: WithCourseForUpdate<{ tx: Transaction; update: UpdateAudit }>,
  userId: bigint,
  input: SaveSettingsInput,
): Promise<VersionResult | SaveSettingsError> {
  return withCourse(input.courseId, userId, "teacher", async ({ tx, update }) => {
    const updated = await data.saveSettings(
      tx,
      input.courseId,
      input.expectedVersion,
      input.settings,
      update,
    );

    return updated.success ? { version: updated.version } : "STALE_COURSE";
  });
}
