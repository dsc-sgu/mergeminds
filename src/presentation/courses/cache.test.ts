import { QueryClient } from "@tanstack/react-query";
import { expect, it } from "vitest";
import {
  invalidateAfterStudentRemoval,
  invalidateRoster,
  invalidateCourse,
  invalidateCourseList,
  removeCourse,
} from "./cache.ui.ts";
import { details, rosterKey, rpc } from "./client.ui.ts";

const list = rpc.list.queryOptions().queryKey;
const course = details(1n).queryKey;
const roster = rosterKey(1n);
const other = details(2n).queryKey;
const otherRoster = rosterKey(2n);
const untouched = [other, otherRoster, [...course, "history"], [...roster, "history"]];

function populatedCache() {
  const cache = new QueryClient();

  for (const key of [list, course, roster, ...untouched]) {
    cache.setQueryData(key, "cached");
  }

  return cache;
}

it("после создания устаревает только список курсов", async () => {
  const cache = populatedCache();

  await invalidateCourseList(cache);

  expect(cache.getQueryState(list)?.isInvalidated).toBe(true);
  for (const key of [course, roster, ...untouched]) {
    expect(cache.getQueryState(key)?.isInvalidated).toBe(false);
  }
});

it("после изменения устаревают только список и данные изменённого курса", async () => {
  const cache = populatedCache();

  await invalidateCourse(cache, 1n);

  expect(cache.getQueryState(list)?.isInvalidated).toBe(true);
  expect(cache.getQueryState(course)?.isInvalidated).toBe(true);
  for (const key of [roster, ...untouched]) {
    expect(cache.getQueryState(key)?.isInvalidated).toBe(false);
  }
});

it("изменение состава затрагивает только состав текущего курса", async () => {
  const cache = populatedCache();

  await invalidateRoster(cache, 1n);

  expect(cache.getQueryState(roster)?.isInvalidated).toBe(true);
  for (const key of [list, course, ...untouched]) {
    expect(cache.getQueryState(key)?.isInvalidated).toBe(false);
  }
});

it("после исключения студентов устаревают состав и данные курса, но не список курсов", async () => {
  const cache = populatedCache();

  await invalidateAfterStudentRemoval(cache, 1n);

  expect(cache.getQueryState(roster)?.isInvalidated).toBe(true);
  expect(cache.getQueryState(course)?.isInvalidated).toBe(true);
  for (const key of [list, ...untouched]) {
    expect(cache.getQueryState(key)?.isInvalidated).toBe(false);
  }
});

it("удаление очищает данные и состав только удалённого курса", () => {
  const cache = populatedCache();

  removeCourse(cache, 1n);

  expect(cache.getQueryState(course)).toBeUndefined();
  expect(cache.getQueryState(roster)).toBeUndefined();
  for (const key of [list, ...untouched]) {
    expect(cache.getQueryState(key)).toBeDefined();
  }
});
