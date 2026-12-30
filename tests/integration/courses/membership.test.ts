import { err, ok } from "../../../src/domain/result.shared.ts";
import { expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { joinCourse } from "../../../src/use-cases/courses/join.server.ts";
import type { Db } from "../../../src/modules/postgres/public.server.ts";
import { rollbackTest } from "../../helpers/database";
import { now, settings, setupCourse, setupCourseWithThreeUsers } from "../../fixtures/courses";

async function setupStudents(db: Db) {
  const { owner, users, courseId } = await setupCourseWithThreeUsers(db);

  await owner.addGroup({ courseId });
  const [first, last] = (await owner.roster(courseId)).groups;
  const join = (i: number) =>
    joinCourse(db, courseId, users[i].id, { role: "student", groupId: first.id }, now);

  expect(await join(1)).toStrictEqual(ok());
  expect(await join(2)).toStrictEqual(ok());
  const { students } = await owner.roster(courseId);

  return { owner, courseId, first, last, join, students };
}

it("перевод в ту же подгруппу сохраняет состав", () =>
  rollbackTest("repeatable read", async ({ db }) => {
    const { owner, courseId, students, first } = await setupStudents(db);

    await owner.moveStudents({ courseId, students, targetGroupId: first.id });
    expect((await owner.roster(courseId)).students).toEqual(students);
  }));

it("посторонняя ошибка БД при переводе не превращается в ROSTER_CHANGED", () =>
  rollbackTest("repeatable read", async ({ db }) => {
    const { owner, courseId, students, last } = await setupStudents(db);

    // Ограничение действует только в этом тесте и нарушается при первом UPDATE.
    await db.execute(
      sql`alter table memberships add constraint reject_move check (updated_at is null)`,
    );

    await expect(
      owner.moveStudents({ courseId, students, targetGroupId: last.id }),
    ).rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR", status: 500 });
    expect((await owner.roster(courseId)).students).toEqual(students);

    await db.execute(sql`alter table memberships drop constraint reject_move`);
    await expect(
      owner.moveStudents({ courseId, students, targetGroupId: last.id }),
    ).resolves.toEqual({ ok: true });
  }));

it("исключение отклоняет повторяющийся ID участия и сохраняет весь состав", () =>
  rollbackTest("repeatable read", async ({ db }) => {
    const { owner, courseId, students } = await setupStudents(db);

    await expect(
      owner.removeStudents({ courseId, students: [students[0], students[1], students[0]] }),
    ).rejects.toMatchObject({ code: "ROSTER_CHANGED", status: 409 });
    expect((await owner.roster(courseId)).students).toEqual(students);
  }));

it("нельзя исключить участников другого курса", () =>
  rollbackTest("repeatable read", async ({ db }) => {
    const { owner, students } = await setupStudents(db);
    const foreignCourseId = await owner.create(settings);

    await expect(
      owner.removeStudents({ courseId: foreignCourseId, students }),
    ).rejects.toMatchObject({
      code: "ROSTER_CHANGED",
      status: 409,
    });
  }));

it("нельзя удалить подгруппу со студентами", () =>
  rollbackTest("repeatable read", async ({ db }) => {
    const { owner, courseId, first } = await setupStudents(db);

    await expect(owner.deleteGroup({ courseId, groupId: first.id })).rejects.toMatchObject({
      code: "HAS_STUDENTS",
      status: 409,
    });
  }));

it.each(["перевод", "исключение"])(
  "%s отклоняет весь выбор после перемещения одного студента",
  (operation) =>
    rollbackTest("repeatable read", async ({ db }) => {
      const { owner, courseId, students, last } = await setupStudents(db);

      await owner.moveStudents({ courseId, students: [students[1]], targetGroupId: last.id });

      const request =
        operation === "перевод"
          ? owner.moveStudents({ courseId, students, targetGroupId: last.id })
          : owner.removeStudents({ courseId, students });

      await expect(request).rejects.toMatchObject({ code: "ROSTER_CHANGED", status: 409 });
      const updated = (await owner.roster(courseId)).students;

      expect(updated[0]).toEqual(students[0]);
      expect(updated[1]).toEqual({ ...students[1], groupId: last.id });
    }),
);

it.each(["перепутанные подгруппы", "дубликат участия"])("перевод отклоняет %s", (reason) =>
  rollbackTest("repeatable read", async ({ db }) => {
    const { owner, courseId, students, first, last } = await setupStudents(db);

    await owner.moveStudents({ courseId, students: [students[1]], targetGroupId: last.id });
    const updated = (await owner.roster(courseId)).students;
    // Наборы ID совпадают, но исходные подгруппы перепутаны.
    const swapped = [
      { id: updated[0].id, groupId: last.id },
      { id: updated[1].id, groupId: first.id },
    ];

    const selection = reason === "дубликат участия" ? [updated[0], updated[0]] : swapped;

    await expect(
      owner.moveStudents({ courseId, students: selection, targetGroupId: last.id }),
    ).rejects.toMatchObject({ code: "ROSTER_CHANGED", status: 409 });
    expect((await owner.roster(courseId)).students).toEqual(updated);
  }),
);

it("повторное вступление делает выбор устаревшим для перевода и исключения", () =>
  rollbackTest("repeatable read", async ({ db }) => {
    const { owner, courseId, students, last, join } = await setupStudents(db);

    await owner.moveStudents({ courseId, students: [students[1]], targetGroupId: last.id });
    const updated = (await owner.roster(courseId)).students;

    await owner.removeStudents({ courseId, students: [updated[1]] });
    expect(await join(2)).toStrictEqual(ok());
    await expect(
      owner.moveStudents({ courseId, students, targetGroupId: last.id }),
    ).rejects.toMatchObject({ code: "ROSTER_CHANGED", status: 409 });
    await expect(owner.removeStudents({ courseId, students })).rejects.toMatchObject({
      code: "ROSTER_CHANGED",
      status: 409,
    });
    const current = (await owner.roster(courseId)).students;

    expect(current).toHaveLength(2);
    expect(current[0]).toEqual(students[0]);
    expect(current[1].id).not.toBe(students[1].id);
  }));

it("перевод в удалённую подгруппу не меняет состав", () =>
  rollbackTest("repeatable read", async ({ db }) => {
    const { owner, courseId, students, last } = await setupStudents(db);

    await owner.deleteGroup({ courseId, groupId: last.id });
    const current = (await owner.roster(courseId)).students;

    await expect(
      owner.moveStudents({ courseId, students: current, targetGroupId: last.id }),
    ).rejects.toMatchObject({ code: "ROSTER_CHANGED", status: 409 });
    expect((await owner.roster(courseId)).students).toEqual(students);
  }));

it.each(["другая", "удалённая", "чужая"])(
  "повторное вступление сохраняет роль и подгруппу, даже если указана %s подгруппа",
  (kind) =>
    rollbackTest("repeatable read", async ({ db }) => {
      const { owner, other, users, courseId } = await setupCourse(db);
      const foreignCourse = await owner.create({ ...settings, name: "Чужой курс" });

      await owner.addGroup({ courseId });
      const [firstGroup, secondGroup] = (await owner.roster(courseId)).groups;
      const [foreignGroup] = (await owner.roster(foreignCourse)).groups;

      expect(
        await joinCourse(
          db,
          courseId,
          users[1].id,
          { role: "student", groupId: firstGroup.id },
          now,
        ),
      ).toStrictEqual(ok());

      if (kind === "удалённая") {
        await owner.deleteGroup({ courseId, groupId: secondGroup.id });
      }

      const groupId = kind === "чужая" ? foreignGroup.id : secondGroup.id;

      expect(
        await joinCourse(db, courseId, users[1].id, { role: "student", groupId }, now),
      ).toStrictEqual(err({ code: "ALREADY_MEMBER" }));
      expect(await other.get(courseId)).toMatchObject({ role: "student" });
      expect((await owner.roster(courseId)).students).toMatchObject([{ groupId: firstGroup.id }]);
      expect((await owner.roster(courseId)).teachers).toMatchObject([{ role: "owner" }]);
    }),
);

it("повторное вступление не меняет роль студента на преподавателя", () =>
  rollbackTest("repeatable read", async ({ db }) => {
    const { owner, other, users, courseId } = await setupCourse(db);
    const [firstGroup] = (await owner.roster(courseId)).groups;

    expect(
      await joinCourse(db, courseId, users[1].id, { role: "student", groupId: firstGroup.id }, now),
    ).toStrictEqual(ok());
    expect(await joinCourse(db, courseId, users[1].id, { role: "teacher" }, now)).toStrictEqual(
      err({ code: "ALREADY_MEMBER" }),
    );
    expect(await other.get(courseId)).toMatchObject({ role: "student" });
  }));

it("участие владельца имеет приоритет над ошибкой удалённой подгруппы", () =>
  rollbackTest("repeatable read", async ({ db }) => {
    const { owner, users, courseId } = await setupCourse(db);

    await owner.addGroup({ courseId });
    const [, secondGroup] = (await owner.roster(courseId)).groups;

    await owner.deleteGroup({ courseId, groupId: secondGroup.id });
    expect(
      await joinCourse(
        db,
        courseId,
        users[0].id,
        { role: "student", groupId: secondGroup.id },
        now,
      ),
    ).toStrictEqual(err({ code: "ALREADY_MEMBER" }));
    expect((await owner.roster(courseId)).teachers).toMatchObject([{ role: "owner" }]);
  }));

it("после отказа из-за чужой подгруппы студент может вступить в свою", () =>
  rollbackTest("repeatable read", async ({ db }) => {
    const { owner, users, courseId } = await setupCourse(db);
    const foreignCourse = await owner.create({ ...settings, name: "Чужой курс" });
    const [firstGroup] = (await owner.roster(courseId)).groups;
    const [foreignGroup] = (await owner.roster(foreignCourse)).groups;

    expect(
      await joinCourse(db, courseId, users[1].id, { role: "student", groupId: firstGroup.id }, now),
    ).toStrictEqual(ok());
    expect(
      await joinCourse(
        db,
        foreignCourse,
        users[1].id,
        { role: "student", groupId: firstGroup.id },
        now,
      ),
    ).toStrictEqual(err({ code: "ROSTER_CHANGED" }));
    expect(
      await joinCourse(
        db,
        foreignCourse,
        users[1].id,
        { role: "student", groupId: foreignGroup.id },
        now,
      ),
    ).toStrictEqual(ok());
  }));

it.each(["teacher", "student"] as const)(
  "вступление %s не скрывает нарушение внешнего ключа пользователя",
  (role) =>
    rollbackTest("repeatable read", async ({ db }) => {
      const { courseId, owner } = await setupCourse(db);
      const [group] = (await owner.roster(courseId)).groups;
      const participation = role === "student" ? { role, groupId: group.id } : { role };

      await expect(joinCourse(db, courseId, 999999999n, participation, now)).rejects.toMatchObject({
        cause: {
          code: "23503",
          constraint: expect.stringMatching(/^memberships_(?:user_id|created_by)_users_id_fkey$/),
        },
      });
    }),
);

it("после исключения студент может заново вступить преподавателем", () =>
  rollbackTest("repeatable read", async ({ db }) => {
    const { owner, other, users, courseId } = await setupCourse(db);
    const [group] = (await owner.roster(courseId)).groups;

    expect(
      await joinCourse(db, courseId, users[1].id, { role: "student", groupId: group.id }, now),
    ).toStrictEqual(ok());
    const { students } = await owner.roster(courseId);

    await owner.removeStudents({ courseId, students });

    expect(await joinCourse(db, courseId, users[1].id, { role: "teacher" }, now)).toStrictEqual(
      ok(),
    );
    expect(await other.get(courseId)).toMatchObject({ role: "teacher" });
  }));
