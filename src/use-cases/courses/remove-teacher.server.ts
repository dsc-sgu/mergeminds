import type { Result } from "../../domain/result.shared.ts";
import type { WithCourseForUpdate, CourseAccessError } from "./support/course-access.server.ts";
import * as data from "../../data/courses/queries.server.ts";

export function removeTeacher(
  withCourse: WithCourseForUpdate,
  userId: bigint,
  input: { courseId: bigint; membershipId: bigint },
): Promise<Result<void, CourseAccessError | { code: "ROSTER_CHANGED" }>> {
  return withCourse(input.courseId, userId, "owner", ({ tx }) =>
    data.removeTeacher(tx, input.courseId, input.membershipId),
  );
}
