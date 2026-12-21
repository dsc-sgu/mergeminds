import type { User } from "../../domain/auth/user.shared.ts";
import { sql } from "drizzle-orm";
import { joinCourse } from "../../use-cases/courses/join.server.ts";
import type { RouterClient } from "@orpc/server";
import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import { RPCHandler } from "@orpc/server/fetch";
import type { RequestContext } from "../../app/request-context.server.ts";
import { expect, it } from "vitest";
import { clock } from "../../../tests/helpers/clock";
import { isolatedDatabase, rollbackTest as runWithRollback } from "../../../tests/helpers/database";
import { api } from "../../app/api.server.ts";
import { createContext } from "../../app/create-context.server.ts";
import { seedUsers } from "../../use-cases/auth/seed-users.server.ts";
import type { Db } from "../../modules/postgres/public.server.ts";

// Вложенные юзкейсы читают курс и состав в снимке внешней транзакции.
const rollbackTest = (run: Parameters<typeof runWithRollback>[0]) =>
  runWithRollback(run, "repeatable read");

const now = () => new Date("2026-10-10");
const handler = new RPCHandler<RequestContext>(api);

const settings = { name: " Курс ", description: " текст ", emoji: "📚" } as const;

async function setup(db: Db, currentTime = now) {
  await seedUsers(db, currentTime());
  const context = await createContext({
    db,
    now: currentTime,
    isProduction: false,
    requestUrl: "http://localhost",
    cookies: { getCookie: () => undefined, setCookie: () => {} },
  });
  const users: User[] = await context.auth.listUsers();

  function client(index: number) {
    const link = new RPCLink({
      url: "http://localhost/rpc",
      fetch: async (request) => {
        const { response } = await handler.handle(request, {
          prefix: "/rpc",
          context: { ...context, user: users[index] ?? null },
        });

        return response ?? new Response(null, { status: 404 });
      },
    });
    const router: RouterClient<typeof api> = createORPCClient(link);

    return router.courses;
  }

  return { owner: client(0), other: client(1), guest: client(-1), users };
}

it("создатель получает черновик и первую подгруппу", () =>
  rollbackTest(async ({ db }) => {
    const { owner, other, guest } = await setup(db);

    await expect(guest.list()).rejects.toMatchObject({ code: "UNAUTHORIZED", status: 401 });
    await expect(guest.addGroup({ courseId: 1n })).rejects.toMatchObject({
      code: "UNAUTHORIZED",
      status: 401,
    });
    await expect(owner.get(9223372036854775807n)).rejects.toMatchObject({ status: 404 });
    await expect(owner.addGroup({ courseId: 9223372036854775807n })).rejects.toMatchObject({
      code: "NOT_FOUND",
      status: 404,
    });

    await db.execute(sql`alter table courses alter column id restart with 9007199254740993`);
    const id = await owner.create(settings);

    expect(id).toBe(9007199254740993n);

    expect(await owner.list()).toEqual([
      { id, name: "Курс", emoji: "📚", role: "owner", status: "draft" },
    ]);
    expect(await other.list()).toEqual([]);
    await expect(other.get(id)).rejects.toMatchObject({ code: "FORBIDDEN", status: 403 });
    expect(await owner.roster(id)).toMatchObject({
      groups: [{ name: "Подгруппа 1" }],
      teachers: [{ role: "owner" }],
      students: [],
    });
  }));

it("версия общая для настроек, смены состояния и удаления, подгруппы и состав её не меняют", () =>
  rollbackTest(async ({ db }) => {
    const { owner, other, users } = await setup(db);
    const courseId = await owner.create(settings);

    // Повторный перевод в текущее состояние с актуальной версией не меняет версию и аудит.
    expect(await owner.setStatus({ courseId, status: "draft", expectedVersion: 1 })).toEqual({
      version: 1,
    });
    expect(await owner.get(courseId)).toMatchObject({ version: 1, status: "draft" });

    // Смена состояния увеличивает версию; устаревшее сохранение отклоняется.
    expect(await owner.setStatus({ courseId, status: "open", expectedVersion: 1 })).toEqual({
      version: 2,
    });
    await expect(
      owner.saveSettings({ courseId, settings, expectedVersion: 1 }),
    ).rejects.toMatchObject({
      code: "STALE_COURSE",
      status: 409,
    });

    // Повторный перевод в уже текущее состояние с устаревшей версией отклоняется.
    await expect(
      owner.setStatus({ courseId, status: "open", expectedVersion: 1 }),
    ).rejects.toMatchObject({
      code: "STALE_COURSE",
      status: 409,
    });

    // Подгруппы и состав не меняют версию курса.
    expect(await owner.addGroup({ courseId })).toEqual({ ok: true });
    const [firstGroup, secondGroup] = (await owner.roster(courseId)).groups;

    expect(
      await owner.renameGroup({ courseId, groupId: secondGroup.id, name: "Практика" }),
    ).toEqual({ ok: true });
    await joinCourse(db, courseId, users[1].id, { role: "student", groupId: firstGroup.id }, now);
    const { students } = await owner.roster(courseId);

    expect(await owner.moveStudents({ courseId, students, targetGroupId: secondGroup.id })).toEqual(
      { ok: true },
    );
    expect(
      await owner.removeStudents({ courseId, students: (await owner.roster(courseId)).students }),
    ).toEqual({ ok: true });
    expect(await owner.deleteGroup({ courseId, groupId: secondGroup.id })).toEqual({ ok: true });
    expect(await owner.get(courseId)).toMatchObject({ version: 2, status: "open" });

    // Сохранение настроек увеличивает версию; устаревшая смена состояния и удаление отклоняются.
    expect(
      await owner.saveSettings({
        courseId,
        settings: { ...settings, emoji: "💻" },
        expectedVersion: 2,
      }),
    ).toEqual({ version: 3 });
    await expect(
      owner.setStatus({ courseId, status: "draft", expectedVersion: 2 }),
    ).rejects.toMatchObject({
      code: "STALE_COURSE",
      status: 409,
    });
    await expect(
      owner.deleteCourse({ courseId, name: "Курс", expectedVersion: 2 }),
    ).rejects.toMatchObject({
      code: "STALE_COURSE",
      status: 409,
    });
    expect(await owner.get(courseId)).toMatchObject({
      version: 3,
      status: "open",
      emoji: "💻",
      description: " текст ",
    });

    // Возврат в подготовку увеличивает версию; устаревшее открытие и сохранение отклоняются.
    expect(await owner.setStatus({ courseId, status: "draft", expectedVersion: 3 })).toEqual({
      version: 4,
    });
    await expect(
      owner.setStatus({ courseId, status: "open", expectedVersion: 3 }),
    ).rejects.toMatchObject({
      code: "STALE_COURSE",
      status: 409,
    });
    await expect(
      owner.saveSettings({ courseId, settings, expectedVersion: 3 }),
    ).rejects.toMatchObject({
      code: "STALE_COURSE",
      status: 409,
    });

    // Версия вне диапазона int4 отклоняется валидацией с 400 BAD_REQUEST.
    await expect(
      owner.saveSettings({ courseId, settings, expectedVersion: 2147483648 }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST", status: 400 });

    // Проверка имени при удалении сохраняется.
    await expect(
      owner.deleteCourse({ courseId, name: "Курс ", expectedVersion: 4 }),
    ).rejects.toMatchObject({ code: "NAME_CHANGED", status: 409 });

    // Удаление с актуальной версией увеличивает версию и закрывает доступ.
    expect(await owner.deleteCourse({ courseId, name: "кУРС", expectedVersion: 4 })).toEqual({
      version: 5,
    });
    expect(await owner.list()).toEqual([]);
    await expect(owner.get(courseId)).rejects.toMatchObject({ code: "NOT_FOUND", status: 404 });
    await expect(owner.roster(courseId)).rejects.toMatchObject({ code: "NOT_FOUND", status: 404 });
    await expect(
      owner.setStatus({ courseId, status: "open", expectedVersion: 5 }),
    ).rejects.toMatchObject({
      code: "NOT_FOUND",
      status: 404,
    });
    await expect(other.get(courseId)).rejects.toMatchObject({ code: "NOT_FOUND", status: 404 });
  }));

it("подгруппы уникальны в курсе, автонумерация пропускает занятые имена", () =>
  rollbackTest(async ({ db }) => {
    const { owner } = await setup(db);
    const courseId = await owner.create(settings);
    const [first] = (await owner.roster(courseId)).groups;

    await expect(owner.deleteGroup({ courseId, groupId: first.id })).rejects.toMatchObject({
      code: "LAST_GROUP",
      status: 409,
    });
    await owner.renameGroup({ courseId, groupId: first.id, name: " подгруппа 2 " });
    await owner.addGroup({ courseId });
    expect((await owner.roster(courseId)).groups.map((g) => g.name)).toEqual([
      "подгруппа 2",
      "Подгруппа 3",
    ]);
    await expect(
      owner.renameGroup({ courseId, groupId: first.id, name: " ПОДГРУППА 3 " }),
    ).rejects.toMatchObject({ code: "GROUP_EXISTS", status: 409 });
  }));

it("удаление чужой или несуществующей подгруппы возвращает ROSTER_CHANGED и не меняет группы", () =>
  rollbackTest(async ({ db }) => {
    const { owner } = await setup(db);
    const courseId = await owner.create(settings);
    const otherCourseId = await owner.create({ ...settings, name: "Другой курс" });

    await owner.addGroup({ courseId });
    const initialGroups = (await owner.roster(courseId)).groups;
    const otherGroups = (await owner.roster(otherCourseId)).groups;

    await expect(owner.deleteGroup({ courseId, groupId: otherGroups[0].id })).rejects.toMatchObject(
      {
        code: "ROSTER_CHANGED",
        status: 409,
      },
    );
    await expect(
      owner.deleteGroup({ courseId, groupId: 9223372036854775807n }),
    ).rejects.toMatchObject({
      code: "ROSTER_CHANGED",
      status: 409,
    });

    expect((await owner.roster(courseId)).groups).toEqual(initialGroups);
    expect((await owner.roster(otherCourseId)).groups).toEqual(otherGroups);
  }));

it("вступление не заменяет роль, студент не видит черновик и состав", () =>
  rollbackTest(async ({ db }) => {
    const { owner, other, users } = await setup(db);
    const courseId = await owner.create(settings);
    const groupId = (await owner.roster(courseId)).groups[0].id;

    await joinCourse(db, courseId, users[1].id, { role: "student", groupId }, now);
    await joinCourse(db, courseId, users[1].id, { role: "teacher" }, now);
    expect(await other.get(courseId)).toEqual({
      id: courseId,
      name: "Курс",
      status: "draft",
      role: "student",
      emoji: "📚",
    });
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

    await owner.setStatus({ courseId, status: "open", expectedVersion: 1 });
    expect(await other.get(courseId)).toMatchObject({ description: " текст " });
    await expect(
      owner.setStatus({ courseId, status: "draft", expectedVersion: 2 }),
    ).rejects.toMatchObject({
      code: "HAS_STUDENTS",
      status: 409,
    });
  }));

it("перевод и исключение проверяют весь выбор, включая повторное вступление", () =>
  rollbackTest(async ({ db }) => {
    await db.execute(
      sql`insert into users(full_name,email,created_at,updated_at) values ('Иван Петров','another@example.test',now(),now())`,
    );
    const { owner, users } = await setup(db);
    const courseId = await owner.create(settings);
    const foreignCourseId = await owner.create(settings);

    await owner.addGroup({ courseId });
    const [first, last] = (await owner.roster(courseId)).groups;
    const join = (i: number) =>
      joinCourse(db, courseId, users[i].id, { role: "student", groupId: first.id }, now);

    await join(1);
    await join(2);
    const { students } = await owner.roster(courseId);

    await owner.moveStudents({ courseId, students, targetGroupId: first.id });
    expect((await owner.roster(courseId)).students).toEqual(students);

    await expect(
      owner.removeStudents({ courseId: foreignCourseId, students }),
    ).rejects.toMatchObject({
      code: "ROSTER_CHANGED",
      status: 409,
    });
    await expect(owner.deleteGroup({ courseId, groupId: first.id })).rejects.toMatchObject({
      code: "HAS_STUDENTS",
      status: 409,
    });
    await owner.moveStudents({ courseId, students: [students[1]], targetGroupId: last.id });
    await expect(
      owner.moveStudents({ courseId, students, targetGroupId: last.id }),
    ).rejects.toMatchObject({ code: "ROSTER_CHANGED", status: 409 });
    await expect(owner.removeStudents({ courseId, students })).rejects.toMatchObject({
      code: "ROSTER_CHANGED",
      status: 409,
    });

    const updated = (await owner.roster(courseId)).students;

    expect(updated[0]).toEqual(students[0]);
    expect(updated[1]).toEqual({ ...students[1], groupId: last.id });

    // Наборы ID совпадают, но исходные подгруппы перепутаны.
    const swapped = [
      { id: updated[0].id, groupId: last.id },
      { id: updated[1].id, groupId: first.id },
    ];

    for (const selection of [swapped, [updated[0], updated[0]]]) {
      await expect(
        owner.moveStudents({ courseId, students: selection, targetGroupId: last.id }),
      ).rejects.toMatchObject({ code: "ROSTER_CHANGED", status: 409 });
      expect((await owner.roster(courseId)).students).toEqual(updated);
    }

    await owner.removeStudents({ courseId, students: [updated[1]] });
    await join(2);
    await expect(
      owner.moveStudents({ courseId, students, targetGroupId: last.id }),
    ).rejects.toMatchObject({ code: "ROSTER_CHANGED", status: 409 });
    await expect(owner.removeStudents({ courseId, students })).rejects.toMatchObject({
      code: "ROSTER_CHANGED",
      status: 409,
    });

    await owner.deleteGroup({ courseId, groupId: last.id });
    const current = (await owner.roster(courseId)).students;

    await expect(
      owner.moveStudents({ courseId, students: current, targetGroupId: last.id }),
    ).rejects.toMatchObject({ code: "ROSTER_CHANGED", status: 409 });
    expect(current).toHaveLength(2);
    expect(current[0]).toEqual(students[0]);
  }));

it("только владелец управляет преподавателями и удаляет курс", () =>
  rollbackTest(async ({ db }) => {
    const { owner, other, users } = await setup(db);
    const courseId = await owner.create(settings);

    await joinCourse(db, courseId, users[1].id, { role: "teacher" }, now);
    const { teachers } = await other.roster(courseId);

    await other.saveSettings({ courseId, settings, expectedVersion: 1 });
    await other.addGroup({ courseId });
    await other.setStatus({ courseId, status: "open", expectedVersion: 2 });
    await expect(
      other.deleteCourse({ courseId, name: "Курс", expectedVersion: 3 }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      status: 403,
    });

    await expect(
      other.removeTeacher({ courseId, membershipId: teachers[1].id }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      status: 403,
    });
    await expect(
      owner.removeTeacher({ courseId, membershipId: teachers[0].id }),
    ).rejects.toMatchObject({ code: "ROSTER_CHANGED", status: 409 });
    expect(await owner.removeTeacher({ courseId, membershipId: teachers[1].id })).toEqual({
      ok: true,
    });
    await expect(other.get(courseId)).rejects.toMatchObject({ code: "FORBIDDEN", status: 403 });
  }));

it("независимые подключения сериализуют удаление, вступление и возврат в подготовку", async () => {
  const database = await isolatedDatabase("courses");

  try {
    const { owner, users } = await setup(database.db);
    const { owner: second } = await setup(database.db);
    const courseId = await owner.create(settings);

    await owner.addGroup({ courseId });
    const { groups } = await owner.roster(courseId);
    const results = await Promise.allSettled(
      groups.map(({ id: groupId }, i) => (i ? owner : second).deleteGroup({ courseId, groupId })),
    );

    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results).toContainEqual(
      expect.objectContaining({ reason: expect.objectContaining({ code: "LAST_GROUP" }) }),
    );
    const [group] = (await owner.roster(courseId)).groups;

    await owner.setStatus({ courseId, status: "open", expectedVersion: 1 });
    const [joined, returned] = await Promise.allSettled([
      joinCourse(
        database.db,
        courseId,
        users[1].id,
        {
          role: "student",
          groupId: group.id,
        },
        now,
      ),
      second.setStatus({ courseId, status: "draft", expectedVersion: 2 }),
    ]);

    expect(joined).toMatchObject({ value: "JOINED" });
    if (returned.status === "rejected") {
      expect(returned.reason).toMatchObject({ code: "HAS_STUDENTS" });
    }

    const currentCourse = await owner.get(courseId);

    expect(currentCourse).toMatchObject({
      status: returned.status === "fulfilled" ? "draft" : "open",
      hasStudents: true,
      version: returned.status === "fulfilled" ? 3 : 2,
    });

    const deleteVersion = currentCourse.role === "student" ? 0 : currentCourse.version;

    await owner.deleteCourse({ courseId, name: "Курс", expectedVersion: deleteVersion });
    const audit = await database.pool.query(
      "select version,deleted_by,deleted_at,(select count(*) from memberships) as people,(select count(*) from student_groups) as groups from courses",
    );

    expect(audit.rows).toEqual([
      {
        version: deleteVersion + 1,
        deleted_by: String(users[0].id),
        deleted_at: new Date("2026-10-10"),
        people: "2",
        groups: "1",
      },
    ]);
  } finally {
    await database.close();
  }
});

it("лимиты считаются по кодовым точкам исходного текста", () =>
  rollbackTest(async ({ db }) => {
    const { owner } = await setup(db);
    const input = { ...settings, name: "🔥".repeat(120), description: "🔥\n".repeat(2000) };

    await owner.create(input);
    for (const invalid of [
      { name: input.name + "x" },
      { description: input.description + "x" },
      { name: "  " },
      { description: " \n" },
    ]) {
      await expect(owner.create({ ...input, ...invalid })).rejects.toMatchObject({
        code: "BAD_REQUEST",
      });
    }

    expect(await owner.list()).toHaveLength(1);
  }));

it("права владельца в одном курсе не дают прав в другом, исключение закрывает доступ до нового участия", () =>
  rollbackTest(async ({ db }) => {
    const { owner, other, users } = await setup(db);
    const courseId = await owner.create(settings);
    const own = await other.create(settings);
    const groupId = (await owner.roster(courseId)).groups[0].id;
    const foreign = (await other.roster(own)).groups[0].id;
    const join = (group: bigint) =>
      joinCourse(db, courseId, users[1].id, { role: "student", groupId: group }, now);

    await expect(other.roster(courseId)).rejects.toMatchObject({ code: "FORBIDDEN", status: 403 });
    await expect(
      other.setStatus({ courseId, status: "open", expectedVersion: 1 }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      status: 403,
    });
    expect(await join(foreign)).toBe("ROSTER_CHANGED");
    expect(await join(groupId)).toBe("JOINED");

    await owner.setStatus({ courseId, status: "open", expectedVersion: 1 });
    const { students } = await owner.roster(courseId);

    await expect(
      owner.moveStudents({ courseId, targetGroupId: foreign, students }),
    ).rejects.toMatchObject({ code: "ROSTER_CHANGED", status: 409 });
    await expect(other.removeStudents({ courseId, students })).rejects.toMatchObject({
      code: "FORBIDDEN",
      status: 403,
    });
    await owner.removeStudents({ courseId, students });

    expect((await other.list()).map((c) => c.id)).toEqual([own]);
    await expect(other.get(courseId)).rejects.toMatchObject({ code: "FORBIDDEN", status: 403 });
    expect(await join(groupId)).toBe("JOINED");
    expect(await other.get(courseId)).toMatchObject({ role: "student", description: " текст " });
    expect((await owner.roster(courseId)).students[0].id).not.toBe(students[0].id);
  }));

it("проверяет текущее название при удалении и границы имени подгруппы", () =>
  rollbackTest(async ({ db }) => {
    const { owner, other, users } = await setup(db);
    const courseId = await owner.create(settings);
    const groupId = (await owner.roster(courseId)).groups[0].id;
    const rename = (name: string) => owner.renameGroup({ courseId, groupId, name });

    await rename("  " + "🎓".repeat(30) + " ");
    expect((await owner.roster(courseId)).groups[0].name).toBe("🎓".repeat(30));
    const prefix = "🎓".repeat(28);

    await rename(`${prefix}  \t  А`);
    expect((await owner.roster(courseId)).groups[0].name).toBe(`${prefix} А`);
    await expect(rename("🎓".repeat(31))).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(rename("   ")).rejects.toMatchObject({ code: "BAD_REQUEST" });

    await joinCourse(db, courseId, users[1].id, { role: "teacher" }, now);
    await other.saveSettings({
      courseId,
      expectedVersion: 1,
      settings: { ...settings, name: "Практика" },
    });
    await expect(
      owner.deleteCourse({ courseId, name: "Курс", expectedVersion: 1 }),
    ).rejects.toMatchObject({
      code: "NAME_CHANGED",
      status: 409,
    });
    await expect(
      owner.deleteCourse({ courseId, name: "ПРАКТИКА", expectedVersion: 1 }),
    ).rejects.toMatchObject({ code: "STALE_COURSE", status: 409 });
    await owner.deleteCourse({ courseId, name: "ПРАКТИКА", expectedVersion: 2 });

    await expect(other.get(courseId)).rejects.toMatchObject({ code: "NOT_FOUND", status: 404 });
    expect(await other.list()).toEqual([]);
    expect(await joinCourse(db, courseId, users[1].id, { role: "teacher" }, now)).toBe("NOT_FOUND");
  }));

it("аудит различает создателя и автора изменения курса, подгруппы и участия", async () => {
  const db = await isolatedDatabase("audit");

  try {
    const time = clock();
    const { owner, other, users } = await setup(db.db, time.now);
    const createdAt = time.now();
    const courseId = await owner.create(settings);
    const first = (await owner.roster(courseId)).groups[0].id;

    const initial = await db.pool.query(`
select created_at,created_by,updated_at,updated_by from courses
union all select created_at,created_by,updated_at,updated_by from student_groups
union all select created_at,created_by,updated_at,updated_by from memberships`);
    const creation = {
      created_at: createdAt,
      created_by: String(users[0].id),
      updated_at: null,
      updated_by: null,
    };

    expect(initial.rows).toEqual([creation, creation, creation]);

    time.set("2026-11-05T12:00:00Z");
    const teacher = users[1].id;

    await joinCourse(db.db, courseId, teacher, { role: "teacher" }, time.now);
    await other.addGroup({ courseId });
    const second = (await owner.roster(courseId)).groups[1].id;
    const addedAt = time.now();

    await other.saveSettings({
      courseId,
      expectedVersion: 1,
      settings: { ...settings, name: "Практика" },
    });
    const courseAudit = async () =>
      (await db.pool.query("select created_at,created_by,updated_at,updated_by from courses"))
        .rows[0];

    expect(await courseAudit()).toEqual({
      ...creation,
      updated_at: addedAt,
      updated_by: String(teacher),
    });

    time.set("2026-11-06T12:00:00Z");
    await owner.setStatus({ courseId, status: "open", expectedVersion: 2 });
    await owner.renameGroup({ courseId, groupId: second, name: "Проект" });
    const changed = { updated_at: time.now(), updated_by: String(users[0].id) };

    expect(await courseAudit()).toEqual({ ...creation, ...changed });

    // Повторный перевод в уже текущее состояние не меняет аудит и версию.
    time.set("2026-11-06T18:00:00Z");
    expect(await other.setStatus({ courseId, status: "open", expectedVersion: 3 })).toEqual({
      version: 3,
    });
    expect(await courseAudit()).toEqual({ ...creation, ...changed });
    expect(await owner.get(courseId)).toMatchObject({ version: 3 });

    time.set("2026-11-06T12:00:00Z");

    const groupAudit = await db.pool.query(
      "select created_at,created_by,updated_at,updated_by from student_groups where id=$1",
      [second],
    );

    expect(groupAudit.rows).toEqual([
      { created_at: addedAt, created_by: String(teacher), ...changed },
    ]);

    const { teachers } = await owner.roster(courseId);

    await owner.removeTeacher({ courseId, membershipId: teachers[1].id });
    const joined = time.now();

    await joinCourse(db.db, courseId, teacher, { role: "student", groupId: first }, time.now);
    const { students } = await owner.roster(courseId);

    time.set("2026-11-07T12:00:00Z");
    await owner.moveStudents({ courseId, students, targetGroupId: second });

    time.set("2026-11-08T12:00:00Z");
    await owner.moveStudents({
      courseId,
      students: (await owner.roster(courseId)).students,
      targetGroupId: second,
    });

    const memberAudit = await db.pool.query(
      "select created_at,created_by,updated_at,updated_by from memberships where role='student'",
    );

    expect(memberAudit.rows).toEqual([
      { created_at: joined, created_by: String(teacher), ...changed, updated_at: time.now() },
    ]);

    await owner.deleteCourse({ courseId, name: "Практика", expectedVersion: 3 });
    expect(await courseAudit()).toEqual({ ...creation, ...changed, updated_at: time.now() });
  } finally {
    await db.close();
  }
});

it("БД требует согласованных статуса, времени и автора удаления", () =>
  rollbackTest(async ({ db }) => {
    const { owner, users } = await setup(db);
    const id = await owner.create(settings);

    for (const [change, constraint] of [
      [sql`status = 'deleted', deleted_at = now()`, "courses_deletion"],
      [sql`deleted_by = ${users[0].id}`, "courses_deletion"],
      [sql`status = 'deleted'`, "course_state"],
      [sql`deleted_at = now(), deleted_by = ${users[0].id}`, "course_state"],
      [sql`status = 'unknown'`, "course_state"],
    ] as const) {
      await expect(
        db.transaction((tx) => tx.execute(sql`update courses set ${change} where id = ${id}`)),
      ).rejects.toMatchObject({ cause: { code: "23514", constraint } });
    }
  }));

it("список курсов возвращает черновики и открытые курсы, но исключает удалённые", () =>
  rollbackTest(async ({ db }) => {
    const { owner } = await setup(db);
    const draftId = await owner.create({ ...settings, name: "Черновик" });
    const openId = await owner.create({ ...settings, name: "Открытый" });
    const deletedId = await owner.create({ ...settings, name: "Удалённый" });

    await owner.setStatus({ courseId: openId, status: "open", expectedVersion: 1 });
    await owner.deleteCourse({ courseId: deletedId, name: "Удалённый", expectedVersion: 1 });

    expect(await owner.list()).toEqual([
      { id: draftId, name: "Черновик", emoji: "📚", role: "owner", status: "draft" },
      { id: openId, name: "Открытый", emoji: "📚", role: "owner", status: "open" },
    ]);
  }));

it("повторное вступление возвращает ALREADY_MEMBER даже с неактуальной подгруппой и не скрывает прочие ошибки БД", () =>
  rollbackTest(async ({ db }) => {
    const { owner, other, users } = await setup(db);
    const courseId = await owner.create(settings);
    const foreignCourse = await owner.create({ ...settings, name: "Чужой курс" });

    await owner.addGroup({ courseId });
    const [firstGroup, secondGroup] = (await owner.roster(courseId)).groups;
    const [foreignGroup] = (await owner.roster(foreignCourse)).groups;

    expect(
      await joinCourse(db, courseId, users[1].id, { role: "student", groupId: firstGroup.id }, now),
    ).toBe("JOINED");
    expect(await joinCourse(db, courseId, users[1].id, { role: "teacher" }, now)).toBe(
      "ALREADY_MEMBER",
    );
    expect(
      await joinCourse(
        db,
        courseId,
        users[1].id,
        { role: "student", groupId: secondGroup.id },
        now,
      ),
    ).toBe("ALREADY_MEMBER");

    await owner.deleteGroup({ courseId, groupId: secondGroup.id });
    expect(
      await joinCourse(
        db,
        courseId,
        users[1].id,
        { role: "student", groupId: secondGroup.id },
        now,
      ),
    ).toBe("ALREADY_MEMBER");
    expect(
      await joinCourse(
        db,
        courseId,
        users[1].id,
        { role: "student", groupId: foreignGroup.id },
        now,
      ),
    ).toBe("ALREADY_MEMBER");
    expect(
      await joinCourse(
        db,
        courseId,
        users[0].id,
        { role: "student", groupId: secondGroup.id },
        now,
      ),
    ).toBe("ALREADY_MEMBER");

    expect(await other.get(courseId)).toMatchObject({ role: "student" });
    expect((await owner.roster(courseId)).students).toMatchObject([{ groupId: firstGroup.id }]);
    expect((await owner.roster(courseId)).teachers).toMatchObject([{ role: "owner" }]);

    expect(
      await joinCourse(
        db,
        foreignCourse,
        users[1].id,
        { role: "student", groupId: firstGroup.id },
        now,
      ),
    ).toBe("ROSTER_CHANGED");
    expect(
      await joinCourse(
        db,
        foreignCourse,
        users[1].id,
        { role: "student", groupId: foreignGroup.id },
        now,
      ),
    ).toBe("JOINED");

    await expect(
      joinCourse(db, courseId, 999999999n, { role: "teacher" }, now),
    ).rejects.toMatchObject({
      cause: {
        code: "23503",
        constraint: expect.stringMatching(/^memberships_(?:user_id|created_by)_users_id_fkey$/),
      },
    });
  }));

it("переименование подгруппы полагается на UNIQUE, откатывает вложенную транзакцию и не глотает чужие ошибки", () =>
  rollbackTest(async ({ db }) => {
    const { owner } = await setup(db);
    const courseId = await owner.create(settings);
    const otherCourse = await owner.create({ ...settings, name: "Второй курс" });

    await owner.addGroup({ courseId });
    const [first, second] = (await owner.roster(courseId)).groups;
    const [otherGroup] = (await owner.roster(otherCourse)).groups;

    await owner.renameGroup({ courseId, groupId: first.id, name: "подгруппа 1" });
    expect((await owner.roster(courseId)).groups[0].name).toBe("подгруппа 1");

    await expect(
      owner.renameGroup({ courseId, groupId: first.id, name: " ПОДГРУППА   2 " }),
    ).rejects.toMatchObject({ code: "GROUP_EXISTS", status: 409 });

    await owner.renameGroup({ courseId, groupId: second.id, name: "  Свободное\t \nимя  " });
    await owner.renameGroup({
      courseId: otherCourse,
      groupId: otherGroup.id,
      name: "Свободное имя",
    });
    await expect(
      owner.renameGroup({ courseId, groupId: otherGroup.id, name: "Чужая" }),
    ).rejects.toMatchObject({ code: "ROSTER_CHANGED", status: 409 });

    expect((await owner.roster(courseId)).groups.map((g) => g.name)).toEqual([
      "подгруппа 1",
      "Свободное имя",
    ]);
  }));

it("создание курса откатывает транзакцию при неожиданном конфликте владельца, а переименование не скрывает чужой 23505", async () => {
  const database = await isolatedDatabase("conflicts");

  try {
    const { owner } = await setup(database.db);

    await database.pool.query(`
      create function preinsert_owner_membership() returns trigger as $$
      begin
        insert into memberships (course_id, user_id, role, created_at, created_by)
        values (new.id, new.created_by, 'teacher', new.created_at, new.created_by);
        return new;
      end;
      $$ language plpgsql;

      create trigger trigger_owner_conflict
      after insert on courses
      for each row execute function preinsert_owner_membership();
    `);

    await expect(owner.create(settings)).rejects.toThrow();

    const counts = await database.pool.query(
      "select (select count(*) from courses) as courses, (select count(*) from memberships) as memberships, (select count(*) from student_groups) as groups",
    );

    expect(counts.rows).toEqual([{ courses: "0", memberships: "0", groups: "0" }]);

    await database.pool.query("drop trigger trigger_owner_conflict on courses");
    const courseId = await owner.create(settings);
    const otherCourse = await owner.create({ ...settings, name: "Другой курс" });
    const [first] = (await owner.roster(courseId)).groups;
    const [otherGroup] = (await owner.roster(otherCourse)).groups;

    await owner.renameGroup({
      courseId: otherCourse,
      groupId: otherGroup.id,
      name: "Уникальное",
    });
    await database.pool.query(
      "alter table student_groups add constraint extra_unique_name unique (name)",
    );

    await expect(
      owner.renameGroup({ courseId, groupId: first.id, name: "Уникальное" }),
    ).rejects.toMatchObject({ status: 500 });
  } finally {
    await database.close();
  }
});

async function whileLocked<T>(
  database: Awaited<ReturnType<typeof isolatedDatabase>>,
  lock: bigint | "student_groups",
  startBlocked: () => Promise<T>,
  mutateBeforeCommit: (
    query: (text: string, values?: unknown[]) => Promise<unknown>,
  ) => Promise<void>,
) {
  const client = await database.pool.connect();
  let committed = false;

  try {
    await client.query("begin");
    const {
      rows: [{ pid }],
    } = await client.query<{ pid: number }>("select pg_backend_pid() as pid");

    if (lock === "student_groups") {
      await client.query("lock table student_groups in access exclusive mode");
    } else {
      await client.query("select id from courses where id = $1 for update", [lock]);
    }

    const blocked = startBlocked();

    // Подавляем ранний unhandled rejection до await после commit.
    blocked.catch(() => {});

    const deadline = Date.now() + 5000;
    let waiting = false;

    while (!waiting && Date.now() < deadline) {
      const { rows } = await database.pool.query<{ waiting: boolean }>(
        "select exists(select 1 from pg_stat_activity where pid <> $1 and $1 = any(pg_blocking_pids(pid))) as waiting",
        [pid],
      );

      waiting = rows[0]?.waiting ?? false;
    }

    if (!waiting) {
      throw new Error("Ожидаемая блокировка запроса не наступила");
    }

    await mutateBeforeCommit((text, values) => client.query(text, values));
    await client.query("commit");
    committed = true;

    return await blocked;
  } finally {
    if (!committed) {
      await client.query("rollback").catch(() => {});
    }

    client.release();
  }
}

it("независимые подключения сериализуют гонки вступления, автонумерации, переименования и снятия преподавателя", async () => {
  const database = await isolatedDatabase("races");

  try {
    const { owner, other, users } = await setup(database.db);
    const { owner: ownerSecond, other: otherSecond } = await setup(database.db);
    const courseId = await owner.create(settings);
    const [first] = (await owner.roster(courseId)).groups;

    const joinResults = await Promise.all([
      joinCourse(database.db, courseId, users[1].id, { role: "student", groupId: first.id }, now),
      joinCourse(database.db, courseId, users[1].id, { role: "teacher" }, now),
    ]);

    expect(joinResults.toSorted()).toEqual(["ALREADY_MEMBER", "JOINED"]);
    const membershipRows = await database.pool.query(
      "select role, group_id from memberships where course_id = $1 and user_id = $2",
      [courseId, users[1].id],
    );

    expect(membershipRows.rows).toHaveLength(1);

    await owner.renameGroup({ courseId, groupId: first.id, name: "Подгруппа 2" });
    await Promise.all([owner.addGroup({ courseId }), ownerSecond.addGroup({ courseId })]);
    expect((await owner.roster(courseId)).groups.map((g) => g.name)).toEqual([
      "Подгруппа 2",
      "Подгруппа 3",
      "Подгруппа 4",
    ]);

    const [, secondGroup, thirdGroup] = (await owner.roster(courseId)).groups;
    const renameResults = await Promise.allSettled([
      owner.renameGroup({ courseId, groupId: secondGroup.id, name: "Практика" }),
      ownerSecond.renameGroup({ courseId, groupId: thirdGroup.id, name: " практика " }),
    ]);

    expect(renameResults.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(renameResults).toContainEqual(
      expect.objectContaining({
        status: "rejected",
        reason: expect.objectContaining({ code: "GROUP_EXISTS", status: 409 }),
      }),
    );

    if (membershipRows.rows[0].role === "student") {
      const { students } = await owner.roster(courseId);

      await owner.removeStudents({ courseId, students });
      expect(await joinCourse(database.db, courseId, users[1].id, { role: "teacher" }, now)).toBe(
        "JOINED",
      );
    }

    await expect(
      whileLocked(
        database,
        courseId,
        () => otherSecond.addGroup({ courseId }),
        async (query) => {
          await query("delete from memberships where course_id = $1 and user_id = $2", [
            courseId,
            users[1].id,
          ]);
        },
      ),
    ).rejects.toMatchObject({ code: "FORBIDDEN", status: 403 });

    await expect(other.addGroup({ courseId })).rejects.toMatchObject({
      code: "FORBIDDEN",
      status: 403,
    });

    await expect(
      whileLocked(
        database,
        courseId,
        () => ownerSecond.addGroup({ courseId }),
        async (query) => {
          await query(
            "update courses set status = 'deleted', deleted_at = $2, deleted_by = $3, updated_at = $2, updated_by = $3 where id = $1",
            [courseId, now(), users[0].id],
          );
        },
      ),
    ).rejects.toMatchObject({ code: "NOT_FOUND", status: 404 });
  } finally {
    await database.close();
  }
});

it("состав и подгруппы читаются из одного снимка при переводе студента", async () => {
  const database = await isolatedDatabase("roster");

  try {
    const { owner, users } = await setup(database.db);
    const courseId = await owner.create(settings);

    await owner.addGroup({ courseId });

    const [first, second] = (await owner.roster(courseId)).groups;

    await joinCourse(
      database.db,
      courseId,
      users[1].id,
      { role: "student", groupId: first.id },
      now,
    );

    // Чтение участников завершится, пока запрос подгрупп ждёт блокировку.
    const roster = await whileLocked(
      database,
      "student_groups",
      () => owner.roster(courseId),
      async (query) => {
        await query("update memberships set group_id = $1 where group_id = $2", [
          second.id,
          first.id,
        ]);
        await query("delete from student_groups where id = $1", [first.id]);
      },
    );

    expect(roster).toMatchObject({ groups: [first, second], students: [{ groupId: first.id }] });
    expect(await owner.roster(courseId)).toMatchObject({
      groups: [second],
      students: [{ groupId: second.id }],
    });
  } finally {
    await database.close();
  }
});
