import type { QueryClient } from "@tanstack/react-query";
import { courseQuery, rosterQuery, rpc } from "./client.ui.ts";

export function invalidateCourseList(cache: QueryClient) {
  return cache.invalidateQueries({ queryKey: rpc.list.key() });
}

function invalidateCourseDetails(cache: QueryClient, courseId: bigint) {
  return cache.invalidateQueries({ queryKey: courseQuery(courseId).queryKey, exact: true });
}

export async function invalidateCourse(cache: QueryClient, courseId: bigint) {
  await Promise.all([invalidateCourseList(cache), invalidateCourseDetails(cache, courseId)]);
}

export function invalidateRoster(cache: QueryClient, courseId: bigint) {
  return cache.invalidateQueries({ queryKey: rosterQuery(courseId).queryKey, exact: true });
}

export async function invalidateAfterStudentRemoval(cache: QueryClient, courseId: bigint) {
  // После исключения последнего студента в данных курса меняется hasStudents.
  await Promise.all([invalidateRoster(cache, courseId), invalidateCourseDetails(cache, courseId)]);
}

export function removeCourse(cache: QueryClient, courseId: bigint) {
  cache.removeQueries({ queryKey: courseQuery(courseId).queryKey, exact: true });
  cache.removeQueries({ queryKey: rosterQuery(courseId).queryKey, exact: true });
}
