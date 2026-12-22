import type { QueryClient } from "@tanstack/react-query";
import { details, rosterKey, rpc } from "./client.ui.ts";

export function invalidateCourseList(cache: QueryClient) {
  return cache.invalidateQueries({ queryKey: rpc.list.key() });
}

export async function invalidateCourse(cache: QueryClient, courseId: bigint) {
  await Promise.all([
    invalidateCourseList(cache),
    cache.invalidateQueries({ queryKey: details(courseId).queryKey, exact: true }),
  ]);
}

export function removeCourse(cache: QueryClient, courseId: bigint) {
  cache.removeQueries({ queryKey: details(courseId).queryKey, exact: true });
  cache.removeQueries({ queryKey: rosterKey(courseId), exact: true });
}
