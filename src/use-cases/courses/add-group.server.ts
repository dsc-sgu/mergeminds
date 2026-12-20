import {
  normalizeGroupName,
  type AddGroupError,
  type AddGroupInput,
  type OkResult,
} from "../../domain/courses/course.shared.ts";
import type { WithCourseForUpdate } from "../../domain/courses/course-update.server.ts";
import type { Transaction } from "../../modules/postgres/public.server.ts";
import type { CreationAudit } from "../../data/audit.server.ts";
import * as data from "../../data/courses/queries.server.ts";

export function addGroup(
  withCourse: WithCourseForUpdate<{ tx: Transaction; creation: CreationAudit }>,
  userId: bigint,
  input: AddGroupInput,
): Promise<OkResult | AddGroupError> {
  return withCourse(input.courseId, userId, "teacher", async ({ tx, creation }) => {
    const groups = await data.listGroups(tx, input.courseId);
    const names = new Set(groups.map((g) => normalizeGroupName(g.name)));
    let n = groups.length + 1;

    while (names.has(normalizeGroupName(`Подгруппа ${n}`))) {
      n++;
    }

    await data.insertGroup(tx, input.courseId, `Подгруппа ${n}`, creation);

    return { ok: true };
  });
}
