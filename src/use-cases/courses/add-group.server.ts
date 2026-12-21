import { ok, type Result } from "../../domain/result.shared.ts";
import { normalizeGroupName } from "../../domain/courses/course.shared.ts";
import type { WithCourseForUpdate, CourseAccessError } from "./support/course-access.server.ts";
import * as data from "../../data/courses/queries.server.ts";

export function addGroup(
  withCourse: WithCourseForUpdate,
  userId: bigint,
  input: { courseId: bigint },
): Promise<Result<{ ok: true }, CourseAccessError>> {
  return withCourse(input.courseId, userId, "teacher", async ({ tx, creation }) => {
    const groups = await data.listGroups(tx, input.courseId);
    const names = new Set(groups.map((g) => normalizeGroupName(g.name)));
    let n = groups.length + 1;

    while (names.has(normalizeGroupName(`Подгруппа ${n}`))) {
      n++;
    }

    await data.insertGroup(tx, input.courseId, `Подгруппа ${n}`, creation);

    return ok({ ok: true });
  });
}
