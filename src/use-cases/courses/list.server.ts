import type { Summary } from "../../domain/courses/course.shared.ts";
import type { Db } from "../../modules/postgres/public.server.ts";
import * as data from "../../data/courses/queries.server.ts";

export function listCourses(db: Db, userId: bigint): Promise<Summary[]> {
  return data.listCourses(db, userId);
}
