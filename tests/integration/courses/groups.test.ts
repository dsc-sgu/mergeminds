import { expect, it } from "vitest";
import { rollbackTest } from "@tests/helpers/database";
import { settings, setupCourse, withDatabase } from "@tests/fixtures/courses";

it("последнюю подгруппу нельзя удалить", () =>
  rollbackTest("repeatable read", async ({ db }) => {
    const { owner, courseId } = await setupCourse(db);
    const [first] = (await owner.roster(courseId)).groups;

    await expect(
      owner.deleteGroup({ expectedVersion: 1, courseId, groupId: first.id }),
    ).rejects.toMatchObject({
      code: "LAST_GROUP",
      status: 409,
    });
  }));

it("подгруппы уникальны в курсе, автонумерация пропускает занятые имена", () =>
  rollbackTest("repeatable read", async ({ db }) => {
    const { owner, courseId } = await setupCourse(db);
    const [first] = (await owner.roster(courseId)).groups;

    await owner.renameGroup({
      expectedVersion: 1,
      courseId,
      groupId: first.id,
      name: " подгруппа 2 ",
    });
    await owner.addGroup({ courseId });
    expect((await owner.roster(courseId)).groups.map((g) => g.name)).toEqual([
      "подгруппа 2",
      "Подгруппа 3",
    ]);
    await expect(
      owner.renameGroup({ expectedVersion: 2, courseId, groupId: first.id, name: " ПОДГРУППА 3 " }),
    ).rejects.toMatchObject({ code: "GROUP_EXISTS", status: 409 });
  }));

it("удаление чужой или несуществующей подгруппы возвращает ROSTER_CHANGED и не меняет группы", () =>
  rollbackTest("repeatable read", async ({ db }) => {
    const { owner, courseId } = await setupCourse(db);
    const otherCourseId = await owner.create({ ...settings, name: "Другой курс" });

    await owner.addGroup({ courseId });
    const initialGroups = (await owner.roster(courseId)).groups;
    const otherGroups = (await owner.roster(otherCourseId)).groups;

    await expect(
      owner.deleteGroup({ expectedVersion: 1, courseId, groupId: otherGroups[0].id }),
    ).rejects.toMatchObject({
      code: "ROSTER_CHANGED",
      status: 409,
    });
    await expect(
      owner.deleteGroup({ expectedVersion: 1, courseId, groupId: 9223372036854775807n }),
    ).rejects.toMatchObject({
      code: "ROSTER_CHANGED",
      status: 409,
    });

    expect((await owner.roster(courseId)).groups).toEqual(initialGroups);
    expect((await owner.roster(otherCourseId)).groups).toEqual(otherGroups);
  }));

it("длина имени подгруппы проверяется после нормализации пробелов", () =>
  rollbackTest("repeatable read", async ({ db }) => {
    const { owner, courseId } = await setupCourse(db);
    const groupId = (await owner.roster(courseId)).groups[0].id;
    const rename = async (name: string) =>
      owner.renameGroup({
        expectedVersion: (await owner.roster(courseId)).groups[0].version,
        courseId,
        groupId,
        name,
      });

    await rename("  " + "🎓".repeat(30) + " ");
    expect((await owner.roster(courseId)).groups[0].name).toBe("🎓".repeat(30));
    const prefix = "🎓".repeat(28);

    await rename(`${prefix}  \t  А`);
    expect((await owner.roster(courseId)).groups[0].name).toBe(`${prefix} А`);
    await expect(rename("🎓".repeat(31))).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(rename("   ")).rejects.toMatchObject({ code: "BAD_REQUEST" });
  }));

it("переименование подгруппы проверяет уникальность нормализованного имени в пределах курса", () =>
  rollbackTest("repeatable read", async ({ db }) => {
    const { owner, courseId } = await setupCourse(db);
    const otherCourse = await owner.create({ ...settings, name: "Второй курс" });

    await owner.addGroup({ courseId });
    const [first, second] = (await owner.roster(courseId)).groups;
    const [otherGroup] = (await owner.roster(otherCourse)).groups;

    await owner.renameGroup({
      expectedVersion: 1,
      courseId,
      groupId: first.id,
      name: "подгруппа 1",
    });
    expect((await owner.roster(courseId)).groups[0].name).toBe("подгруппа 1");

    await expect(
      owner.renameGroup({
        expectedVersion: 2,
        courseId,
        groupId: first.id,
        name: " ПОДГРУППА   2 ",
      }),
    ).rejects.toMatchObject({ code: "GROUP_EXISTS", status: 409 });

    await owner.renameGroup({
      expectedVersion: 1,
      courseId,
      groupId: second.id,
      name: "  Свободное\t \nимя  ",
    });
    await owner.renameGroup({
      expectedVersion: 1,
      courseId: otherCourse,
      groupId: otherGroup.id,
      name: "Свободное имя",
    });
    await expect(
      owner.renameGroup({ expectedVersion: 1, courseId, groupId: otherGroup.id, name: "Чужая" }),
    ).rejects.toMatchObject({ code: "ROSTER_CHANGED", status: 409 });

    expect((await owner.roster(courseId)).groups.map((g) => g.name)).toEqual([
      "подгруппа 1",
      "Свободное имя",
    ]);
  }));
it("переименование не скрывает нарушение постороннего ограничения уникальности", () =>
  withDatabase(async (database) => {
    const { owner, courseId } = await setupCourse(database.db);
    const otherCourse = await owner.create({ ...settings, name: "Другой курс" });
    const [first] = (await owner.roster(courseId)).groups;
    const [otherGroup] = (await owner.roster(otherCourse)).groups;

    await owner.renameGroup({
      expectedVersion: 1,
      courseId: otherCourse,
      groupId: otherGroup.id,
      name: "Уникальное",
    });
    await database.pool.query(
      "alter table student_groups add constraint extra_unique_name unique (name)",
    );

    await expect(
      owner.renameGroup({ expectedVersion: 1, courseId, groupId: first.id, name: "Уникальное" }),
    ).rejects.toMatchObject({ status: 500 });
  }));
