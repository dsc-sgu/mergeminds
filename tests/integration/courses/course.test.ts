import { err, ok } from "../../../src/domain/result.shared.ts";
import { expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { joinCourse } from "../../../src/use-cases/courses/join.server.ts";
import { rollbackTest } from "../../helpers/database";
import { now, settings, setup, setupCourse, withDatabase } from "../../fixtures/courses";

it("несуществующий курс недоступен для чтения и изменений", () =>
  rollbackTest("repeatable read", async ({ db }) => {
    const { owner } = await setup(db);

    await expect(owner.get(9223372036854775807n)).rejects.toMatchObject({ status: 404 });
    await expect(owner.addGroup({ courseId: 9223372036854775807n })).rejects.toMatchObject({
      code: "NOT_FOUND",
      status: 404,
    });
  }));

it("HTTP-адаптер oRPC передаёт bigint за пределами точности Number в ответе и запросе", () =>
  rollbackTest("repeatable read", async ({ db }) => {
    const { owner } = await setup(db);

    await db.execute(sql`alter table courses alter column id restart with 9007199254740993`);
    const id = await owner.create(settings);

    expect(id).toBeTypeOf("bigint");
    expect(id).toBe(9007199254740993n);
    expect(await owner.get(id)).toMatchObject({ id, name: "Курс" });
  }));

it("создатель получает черновик и первую подгруппу", () =>
  rollbackTest("repeatable read", async ({ db }) => {
    const { owner } = await setup(db);

    const id = await owner.create(settings);

    expect(await owner.list()).toEqual([
      { id, name: "Курс", emoji: "📚", role: "owner", status: "draft" },
    ]);
    expect(await owner.roster(id)).toMatchObject({
      groups: [{ name: "Подгруппа 1" }],
      teachers: [{ role: "owner" }],
      students: [],
    });
  }));

it("список курсов возвращает черновики и открытые курсы, но исключает удалённые", () =>
  rollbackTest("repeatable read", async ({ db }) => {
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

const maxSettings = { ...settings, name: "🔥".repeat(120), description: "🔥\n".repeat(2000) };

it("создаёт курс на границе длины названия и описания в кодовых точках", () =>
  rollbackTest("repeatable read", async ({ db }) => {
    const { owner } = await setup(db);

    await owner.create(maxSettings);
    expect(await owner.list()).toHaveLength(1);
  }));

it.each([
  ["слишком длинное название", { name: maxSettings.name + "x" }],
  ["слишком длинное описание", { description: maxSettings.description + "x" }],
  ["пустое название", { name: "  " }],
  ["пустое описание", { description: " \n" }],
] as const)("создание курса отклоняет %s", (_, invalid) =>
  rollbackTest("repeatable read", async ({ db }) => {
    const { owner } = await setup(db);

    await expect(owner.create({ ...maxSettings, ...invalid })).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
    expect(await owner.list()).toEqual([]);
  }),
);
it("удаление сверяет текущее имя без учёта регистра и закрывает доступ участникам", () =>
  rollbackTest("repeatable read", async ({ db }) => {
    const { owner, other, users, courseId } = await setupCourse(db);

    expect(await joinCourse(db, courseId, users[1].id, { role: "teacher" }, now)).toStrictEqual(
      ok(),
    );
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
    expect(await joinCourse(db, courseId, users[1].id, { role: "teacher" }, now)).toStrictEqual(
      err({ code: "NOT_FOUND" }),
    );
  }));

it("конфликт участия владельца откатывает создание всего курса", () =>
  withDatabase(async (database) => {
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
  }));
