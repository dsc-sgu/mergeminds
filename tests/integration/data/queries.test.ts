import { expect, it } from "vitest";
import { rollbackTest } from "@tests/helpers/database.ts";
import {
  findCourseForUpdate,
  findCourseWithMembership,
  findGroupForUpdate,
} from "@/data/courses/queries.server.ts";

it("поиск отсутствующего курса или подгруппы возвращает null", () =>
  rollbackTest("read committed", async ({ db }) => {
    expect(await findCourseForUpdate(db, 1n)).toBeNull();
    expect(await findCourseWithMembership(db, 1n, 1n)).toBeNull();
    expect(await findGroupForUpdate(db, 1n, 1n)).toBeNull();
  }));
