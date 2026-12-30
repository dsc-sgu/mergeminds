import { hashKey } from "@tanstack/react-query";
import { createQueryClient } from "@/modules/query-client/public.ui.ts";
import { describe, expect, it } from "vitest";
import {
  invalidateAfterStudentRemoval,
  invalidateRoster,
  invalidateCourse,
  invalidateCourseForReload,
  invalidateCourseList,
  removeCourse,
} from "./cache.ui.ts";
import {
  courseQuery,
  rosterQuery,
  rpc,
  groupMutationKey,
  settingsMutationKey,
} from "./client.ui.ts";

const id = 9007199254740992n;
const nextId = id + 1n;

const list = rpc.list.queryOptions().queryKey;
const course = rpc.get.queryKey({ input: id });
const roster = rpc.roster.queryKey({ input: id });
const other = rpc.get.queryKey({ input: nextId });
const otherRoster = rpc.roster.queryKey({ input: nextId });
const untouched = [other, otherRoster, [...course, "history"], [...roster, "history"]];

function populatedCache() {
  const cache = createQueryClient();

  for (const key of [list, course, roster, ...untouched]) {
    cache.setQueryData(key, "cached");
  }

  return cache;
}

describe("Инвалидация и удаление данных курсов", () => {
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

    await invalidateCourse(cache, id);

    expect(cache.getQueryState(list)?.isInvalidated).toBe(true);
    expect(cache.getQueryState(course)?.isInvalidated).toBe(true);
    for (const key of [roster, ...untouched]) {
      expect(cache.getQueryState(key)?.isInvalidated).toBe(false);
    }
  });

  it("перед явным чтением устаревает только выбранная карточка без автоматического запроса", async () => {
    const cache = createQueryClient();

    await cache.query({ queryKey: other, queryFn: () => "Другой курс" });
    await cache.query({ queryKey: course, queryFn: () => "Текущий курс" });

    await invalidateCourseForReload(cache, id);

    expect(cache.getQueryState(course)?.isInvalidated).toBe(true);
    expect(cache.getQueryState(other)?.isInvalidated).toBe(false);
  });

  it("явная загрузка отменяет только чтение карточки выбранного курса", async () => {
    const cache = createQueryClient();
    const keys = [course, roster, ...untouched];
    let release!: (value: string) => void;
    const response = new Promise<string>((resolve) => {
      release = resolve;
    });

    const reads = Promise.allSettled(
      keys.map((queryKey) => cache.query({ queryKey, queryFn: () => response })),
    );

    await invalidateCourseForReload(cache, id);
    release("Ответ сервера");
    await reads;

    expect(cache.getQueryData(course)).toBeUndefined();
    expect(cache.getQueryState(course)?.isInvalidated).toBe(true);
    for (const key of [roster, ...untouched]) {
      expect(cache.getQueryData(key)).toBe("Ответ сервера");
    }
  });

  it("изменение состава затрагивает только состав текущего курса", async () => {
    const cache = populatedCache();

    await invalidateRoster(cache, id);

    expect(cache.getQueryState(roster)?.isInvalidated).toBe(true);
    for (const key of [list, course, ...untouched]) {
      expect(cache.getQueryState(key)?.isInvalidated).toBe(false);
    }
  });

  it("после исключения студентов устаревают состав и данные курса, но не список курсов", async () => {
    const cache = populatedCache();

    await invalidateAfterStudentRemoval(cache, id);

    expect(cache.getQueryState(roster)?.isInvalidated).toBe(true);
    expect(cache.getQueryState(course)?.isInvalidated).toBe(true);
    for (const key of [list, ...untouched]) {
      expect(cache.getQueryState(key)?.isInvalidated).toBe(false);
    }
  });

  it("удаление очищает данные и состав только удалённого курса", () => {
    const cache = populatedCache();

    removeCourse(cache, id);

    expect(cache.getQueryState(course)).toBeUndefined();
    expect(cache.getQueryState(roster)).toBeUndefined();
    for (const key of [list, ...untouched]) {
      expect(cache.getQueryState(key)).toBeDefined();
    }
  });
});

describe("Ключи и настройки запросов курса", () => {
  it("карточка и состав используют ключи oRPC и обновляются при каждом возврате фокуса", () => {
    expect(courseQuery(id).queryKey).toEqual(course);
    expect(rosterQuery(id).queryKey).toEqual(roster);

    for (const query of [courseQuery(id), rosterQuery(id)]) {
      expect(query.retry).toBe(false);
      expect(query.refetchOnWindowFocus).toBe("always");
    }
  });

  it("фильтр процедуры выбирает состав всех курсов, включая дочерние ключи", () => {
    const cache = populatedCache();

    expect(cache.getQueriesData({ queryKey: rpc.roster.key() }).map(([key]) => key)).toEqual([
      roster,
      otherRoster,
      [...roster, "history"],
    ]);
  });
});

describe("Ключи мутаций курса", () => {
  it("штатный хеш мутаций различает курсы и операции", () => {
    const hashes = [id, nextId].flatMap((courseId) => [
      hashKey(settingsMutationKey(courseId)),
      hashKey(groupMutationKey(courseId)),
    ]);

    expect(new Set(hashes).size).toBe(4);
  });
});
