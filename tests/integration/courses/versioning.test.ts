import { ok } from "@/modules/result/public.shared.ts";
import { assert, expect, it } from "vitest";
import { joinCourse } from "@/use-cases/courses/join.server.ts";
import { rollbackTest } from "@tests/helpers/database";
import { now, settings, setupCourse, setupCourseWithThreeUsers } from "@tests/fixtures/courses";

const staleCourse = { code: "STALE_COURSE", status: 409 };

it("повторная установка текущего статуса не меняет версию", () =>
  rollbackTest("repeatable read", async ({ db }) => {
    const { owner, courseId } = await setupCourse(db);

    expect(await owner.setStatus({ courseId, status: "draft", expectedVersion: 1 })).toEqual({
      version: 1,
    });
    expect(await owner.get(courseId)).toMatchObject({ version: 1, status: "draft" });
  }));

it("открытие курса отклоняет устаревшие настройки и повторное открытие", () =>
  rollbackTest("repeatable read", async ({ db }) => {
    const { owner, courseId } = await setupCourse(db);

    expect(await owner.setStatus({ courseId, status: "open", expectedVersion: 1 })).toEqual({
      version: 2,
    });
    await expect(
      owner.saveSettings({ courseId, settings, expectedVersion: 1 }),
    ).rejects.toMatchObject(staleCourse);

    // Повторный перевод в уже текущее состояние с устаревшей версией отклоняется.
    await expect(
      owner.setStatus({ courseId, status: "open", expectedVersion: 1 }),
    ).rejects.toMatchObject(staleCourse);
  }));

it("изменения подгрупп и состава не меняют версию курса", () =>
  rollbackTest("repeatable read", async ({ db }) => {
    const { owner, users, courseId } = await setupCourse(db);

    expect(await owner.setStatus({ courseId, status: "open", expectedVersion: 1 })).toEqual({
      version: 2,
    });
    expect(await owner.addGroup({ courseId })).toEqual({ ok: true });
    const [firstGroup, secondGroup] = (await owner.roster(courseId)).groups;

    expect(
      await owner.renameGroup({
        expectedVersion: 1,
        courseId,
        groupId: secondGroup.id,
        name: "Практика",
      }),
    ).toEqual({ ok: true });
    expect(
      await joinCourse(db, courseId, users[1].id, { role: "student", groupId: firstGroup.id }, now),
    ).toStrictEqual(ok());
    const { students } = await owner.roster(courseId);

    expect(await owner.moveStudents({ courseId, students, targetGroupId: secondGroup.id })).toEqual(
      { ok: true },
    );
    expect(
      await owner.removeStudents({ courseId, students: (await owner.roster(courseId)).students }),
    ).toEqual({ ok: true });
    expect(
      await owner.deleteGroup({ expectedVersion: 2, courseId, groupId: secondGroup.id }),
    ).toEqual({ ok: true });
    expect(await owner.get(courseId)).toMatchObject({ version: 2, status: "open" });
  }));

it("устаревшее описание второго преподавателя не затирает эмодзи первого", () =>
  rollbackTest("repeatable read", async ({ db }) => {
    const { other: first, third: second, users, courseId } = await setupCourseWithThreeUsers(db);

    expect(await joinCourse(db, courseId, users[1].id, { role: "teacher" }, now)).toStrictEqual(
      ok(),
    );
    expect(await joinCourse(db, courseId, users[2].id, { role: "teacher" }, now)).toStrictEqual(
      ok(),
    );
    const initial = await first.get(courseId);
    const stale = await second.get(courseId);

    assert(initial.role === "teacher" && stale.role === "teacher");
    expect(stale.version).toBe(initial.version);
    expect(stale.emoji).toBe(settings.emoji);

    const saved = await first.saveSettings({
      courseId,
      expectedVersion: initial.version,
      settings: { ...settings, emoji: "💻" },
    });

    await expect(
      second.saveSettings({
        courseId,
        expectedVersion: stale.version,
        settings: { ...settings, description: "Новое описание" },
      }),
    ).rejects.toMatchObject(staleCourse);
    expect(await second.get(courseId)).toMatchObject({
      emoji: "💻",
      description: initial.description,
      version: saved.version,
    });
  }));

it("после сохранения настроек нельзя сменить статус или удалить курс по старой версии", () =>
  rollbackTest("repeatable read", async ({ db }) => {
    const { owner, courseId } = await setupCourse(db);

    expect(await owner.setStatus({ courseId, status: "open", expectedVersion: 1 })).toEqual({
      version: 2,
    });
    expect(
      await owner.saveSettings({
        courseId,
        settings: { ...settings, emoji: "💻" },
        expectedVersion: 2,
      }),
    ).toEqual({ version: 3 });
    await expect(
      owner.setStatus({ courseId, status: "draft", expectedVersion: 2 }),
    ).rejects.toMatchObject(staleCourse);
    await expect(
      owner.deleteCourse({ courseId, name: "Курс", expectedVersion: 2 }),
    ).rejects.toMatchObject(staleCourse);
    expect(await owner.get(courseId)).toMatchObject({
      version: 3,
      status: "open",
      emoji: "💻",
      description: " текст ",
    });
  }));

it("после возврата в подготовку нельзя открыть или сохранить курс по старой версии", () =>
  rollbackTest("repeatable read", async ({ db }) => {
    const { owner, courseId } = await setupCourse(db);

    expect(await owner.setStatus({ courseId, status: "open", expectedVersion: 1 })).toEqual({
      version: 2,
    });
    expect(
      await owner.saveSettings({
        courseId,
        settings: { ...settings, emoji: "💻" },
        expectedVersion: 2,
      }),
    ).toEqual({ version: 3 });
    expect(await owner.setStatus({ courseId, status: "draft", expectedVersion: 3 })).toEqual({
      version: 4,
    });
    await expect(
      owner.setStatus({ courseId, status: "open", expectedVersion: 3 }),
    ).rejects.toMatchObject(staleCourse);
    await expect(
      owner.saveSettings({ courseId, settings, expectedVersion: 3 }),
    ).rejects.toMatchObject(staleCourse);
  }));

it("сохранение настроек отклоняет версию вне диапазона int4", () =>
  rollbackTest("repeatable read", async ({ db }) => {
    const { owner, courseId } = await setupCourse(db);

    await expect(
      owner.saveSettings({ courseId, settings, expectedVersion: 2147483648 }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST", status: 400 });
  }));

it("удаление увеличивает версию и скрывает курс от чтения и записи", () =>
  rollbackTest("repeatable read", async ({ db }) => {
    const { owner, other, courseId } = await setupCourse(db);

    await expect(
      owner.deleteCourse({ courseId, name: "Курс ", expectedVersion: 1 }),
    ).rejects.toMatchObject({ code: "NAME_CHANGED", status: 409 });

    // Удаление с актуальной версией увеличивает версию и закрывает доступ.
    expect(await owner.deleteCourse({ courseId, name: "кУРС", expectedVersion: 1 })).toEqual({
      version: 2,
    });
    expect(await owner.list()).toEqual([]);
    await expect(owner.get(courseId)).rejects.toMatchObject({ code: "NOT_FOUND", status: 404 });
    await expect(owner.roster(courseId)).rejects.toMatchObject({ code: "NOT_FOUND", status: 404 });
    await expect(
      owner.setStatus({ courseId, status: "open", expectedVersion: 2 }),
    ).rejects.toMatchObject({
      code: "NOT_FOUND",
      status: 404,
    });
    await expect(other.get(courseId)).rejects.toMatchObject({ code: "NOT_FOUND", status: 404 });
  }));
