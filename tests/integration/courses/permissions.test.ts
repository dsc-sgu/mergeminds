import { err, ok } from "@/modules/result/public.shared.ts";
import { expect, it } from "vitest";
import { joinCourse } from "@/use-cases/courses/join.server.ts";
import { rollbackTest } from "@tests/helpers/database";
import {
  now,
  settings,
  setup,
  setupCourse,
  setupCourseWithThreeUsers,
} from "@tests/fixtures/courses";

it("все операции с курсами требуют входа", () =>
  rollbackTest("repeatable read", async ({ db }) => {
    const { guest } = await setup(db);
    const courseId = 1n;
    const groupId = 2n;
    const students = [{ id: 3n, groupId, version: 1 }];
    const expectedVersion = 1;

    const calls = {
      list: () => guest.list(),
      create: () => guest.create(settings),
      get: () => guest.get(courseId),
      roster: () => guest.roster(courseId),
      saveSettings: () => guest.saveSettings({ courseId, settings, expectedVersion }),
      setStatus: () => guest.setStatus({ courseId, status: "open", expectedVersion }),
      deleteCourse: () => guest.deleteCourse({ courseId, name: "Курс", expectedVersion }),
      addGroup: () => guest.addGroup({ courseId }),
      renameGroup: () =>
        guest.renameGroup({ expectedVersion: 1, courseId, groupId, name: "Группа" }),
      deleteGroup: () => guest.deleteGroup({ expectedVersion: 1, courseId, groupId }),
      removeTeacher: () => guest.removeTeacher({ expectedVersion: 1, courseId, membershipId: 4n }),
      moveStudents: () => guest.moveStudents({ courseId, students, targetGroupId: 5n }),
      removeStudents: () => guest.removeStudents({ courseId, students }),
    } satisfies Record<keyof typeof guest, () => Promise<unknown>>;

    for (const [name, call] of Object.entries(calls)) {
      await expect(call(), name).rejects.toMatchObject({ code: "UNAUTHORIZED", status: 401 });
    }
  }));

it("посторонний пользователь не видит чужой курс", () =>
  rollbackTest("repeatable read", async ({ db }) => {
    const { owner, other } = await setup(db);
    const id = await owner.create(settings);

    expect(await other.list()).toEqual([]);
    await expect(other.get(id)).rejects.toMatchObject({ code: "FORBIDDEN", status: 403 });
  }));

it("студент видит описание только после открытия курса", () =>
  rollbackTest("repeatable read", async ({ db }) => {
    const { owner, other, users, courseId } = await setupCourse(db);
    const groupId = (await owner.roster(courseId)).groups[0].id;

    expect(
      await joinCourse(db, courseId, users[1].id, { role: "student", groupId }, now),
    ).toStrictEqual(ok());
    expect(await joinCourse(db, courseId, users[1].id, { role: "teacher" }, now)).toStrictEqual(
      err({ code: "ALREADY_MEMBER" }),
    );
    expect(await other.get(courseId)).toEqual({
      id: courseId,
      name: "Курс",
      status: "draft",
      role: "student",
      emoji: "📚",
    });
    await owner.setStatus({ courseId, status: "open", expectedVersion: 1 });
    expect(await other.get(courseId)).toMatchObject({ description: " текст " });
  }));

it("студенту недоступны состав и изменение курса", () =>
  rollbackTest("repeatable read", async ({ db }) => {
    const { owner, other, users, courseId } = await setupCourse(db);
    const groupId = (await owner.roster(courseId)).groups[0].id;

    expect(
      await joinCourse(db, courseId, users[1].id, { role: "student", groupId }, now),
    ).toStrictEqual(ok());
    await expect(other.roster(courseId)).rejects.toMatchObject({ code: "FORBIDDEN", status: 403 });
    await expect(other.addGroup({ courseId })).rejects.toMatchObject({
      code: "FORBIDDEN",
      status: 403,
    });
    await expect(
      other.saveSettings({ courseId, settings, expectedVersion: 1 }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      status: 403,
    });
  }));

it("курс со студентом нельзя вернуть в подготовку", () =>
  rollbackTest("repeatable read", async ({ db }) => {
    const { owner, users, courseId } = await setupCourse(db);
    const groupId = (await owner.roster(courseId)).groups[0].id;

    expect(
      await joinCourse(db, courseId, users[1].id, { role: "student", groupId }, now),
    ).toStrictEqual(ok());
    await owner.setStatus({ courseId, status: "open", expectedVersion: 1 });
    await expect(
      owner.setStatus({ courseId, status: "draft", expectedVersion: 2 }),
    ).rejects.toMatchObject({
      code: "HAS_STUDENTS",
      status: 409,
    });
  }));

it("преподаватель управляет настройками и подгруппами, но не удаляет курс", () =>
  rollbackTest("repeatable read", async ({ db }) => {
    const { other, users, courseId } = await setupCourse(db);

    expect(await joinCourse(db, courseId, users[1].id, { role: "teacher" }, now)).toStrictEqual(
      ok(),
    );
    await other.saveSettings({ courseId, settings, expectedVersion: 1 });
    await other.addGroup({ courseId });
    await other.setStatus({ courseId, status: "open", expectedVersion: 2 });
    await expect(
      other.deleteCourse({ courseId, name: "Курс", expectedVersion: 3 }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      status: 403,
    });
  }));

it.each(["перевод", "исключение"])("права преподавателя допускают %s студента", (operation) =>
  rollbackTest("repeatable read", async ({ db }) => {
    const { owner, other: teacher, users, courseId } = await setupCourseWithThreeUsers(db);

    await owner.addGroup({ courseId });
    const [source, target] = (await owner.roster(courseId)).groups;

    expect(await joinCourse(db, courseId, users[1].id, { role: "teacher" }, now)).toStrictEqual(
      ok(),
    );
    expect(
      await joinCourse(db, courseId, users[2].id, { role: "student", groupId: source.id }, now),
    ).toStrictEqual(ok());
    const { students } = await teacher.roster(courseId);

    expect(students).toHaveLength(1);

    if (operation === "перевод") {
      await teacher.moveStudents({ courseId, students, targetGroupId: target.id });
      expect((await owner.roster(courseId)).students).toEqual([
        { ...students[0], version: 2, groupId: target.id },
      ]);
    } else {
      await teacher.removeStudents({ courseId, students });
      expect((await owner.roster(courseId)).students).toEqual([]);
    }
  }),
);

it("только владелец может снять преподавателя, сам владелец остаётся", () =>
  rollbackTest("repeatable read", async ({ db }) => {
    const { owner, other, users, courseId } = await setupCourse(db);

    expect(await joinCourse(db, courseId, users[1].id, { role: "teacher" }, now)).toStrictEqual(
      ok(),
    );
    const { teachers } = await other.roster(courseId);

    await expect(
      other.removeTeacher({ expectedVersion: 1, courseId, membershipId: teachers[1].id }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      status: 403,
    });
    await expect(
      owner.removeTeacher({ expectedVersion: 1, courseId, membershipId: teachers[0].id }),
    ).rejects.toMatchObject({ code: "ROSTER_CHANGED", status: 409 });
    await expect(
      owner.removeTeacher({ courseId, membershipId: teachers[1].id, expectedVersion: 2 }),
    ).rejects.toMatchObject({ code: "ROSTER_CHANGED", status: 409 });
    expect(
      await owner.removeTeacher({ expectedVersion: 1, courseId, membershipId: teachers[1].id }),
    ).toEqual({
      ok: true,
    });
    await expect(other.get(courseId)).rejects.toMatchObject({ code: "FORBIDDEN", status: 403 });
  }));

it("права владельца действуют только в своём курсе", () =>
  rollbackTest("repeatable read", async ({ db }) => {
    const { other, courseId } = await setupCourse(db);

    await other.create(settings);
    await expect(other.roster(courseId)).rejects.toMatchObject({ code: "FORBIDDEN", status: 403 });
    await expect(
      other.setStatus({ courseId, status: "open", expectedVersion: 1 }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      status: 403,
    });
  }));

it("нельзя вступить или перевести студента в подгруппу другого курса", () =>
  rollbackTest("repeatable read", async ({ db }) => {
    const { owner, other, users, courseId } = await setupCourse(db);
    const own = await other.create(settings);
    const groupId = (await owner.roster(courseId)).groups[0].id;
    const foreign = (await other.roster(own)).groups[0].id;
    const join = (group: bigint) =>
      joinCourse(db, courseId, users[1].id, { role: "student", groupId: group }, now);

    expect(await join(foreign)).toStrictEqual(err({ code: "ROSTER_CHANGED" }));
    expect(await join(groupId)).toStrictEqual(ok());

    await owner.setStatus({ courseId, status: "open", expectedVersion: 1 });
    const { students } = await owner.roster(courseId);

    await expect(
      owner.moveStudents({ courseId, targetGroupId: foreign, students }),
    ).rejects.toMatchObject({ code: "ROSTER_CHANGED", status: 409 });
  }));

it("исключение закрывает доступ до нового вступления с новым ID участия", () =>
  rollbackTest("repeatable read", async ({ db }) => {
    const { owner, other, users, courseId } = await setupCourse(db);
    const own = await other.create(settings);
    const groupId = (await owner.roster(courseId)).groups[0].id;
    const join = (group: bigint) =>
      joinCourse(db, courseId, users[1].id, { role: "student", groupId: group }, now);

    expect(await join(groupId)).toStrictEqual(ok());

    await owner.setStatus({ courseId, status: "open", expectedVersion: 1 });
    const { students } = await owner.roster(courseId);

    await expect(other.removeStudents({ courseId, students })).rejects.toMatchObject({
      code: "FORBIDDEN",
      status: 403,
    });
    await owner.removeStudents({ courseId, students });

    expect((await other.list()).map((c) => c.id)).toEqual([own]);
    await expect(other.get(courseId)).rejects.toMatchObject({ code: "FORBIDDEN", status: 403 });
    expect(await join(groupId)).toStrictEqual(ok());
    expect(await other.get(courseId)).toMatchObject({ role: "student", description: " текст " });
    expect((await owner.roster(courseId)).students[0].id).not.toBe(students[0].id);
  }));
