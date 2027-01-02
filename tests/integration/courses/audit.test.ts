import { ok } from "@/modules/result/public.shared.ts";
import { expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { joinCourse } from "@/use-cases/courses/join.server.ts";
import { rollbackTest } from "@tests/helpers/database";
import { clock } from "@tests/helpers/clock";
import { now, settings, setup, setupCourse, withDatabase } from "@tests/fixtures/courses";

it("создание курса записывает автора и время курса, первой подгруппы и участия", () =>
  withDatabase(async (database) => {
    const time = clock();
    const { owner, users } = await setup(database.db, time.now);
    const createdAt = time.now();

    await owner.create(settings);

    const initial = await database.pool.query(`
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
  }));

it("изменения курса сохраняют автора создания, повторный статус не меняет аудит", () =>
  withDatabase(async (database) => {
    const time = clock();
    const { owner, other, users } = await setup(database.db, time.now);
    const createdAt = time.now();
    const courseId = await owner.create(settings);
    const creation = {
      created_at: createdAt,
      created_by: String(users[0].id),
      updated_at: null,
      updated_by: null,
    };

    time.set("2026-11-05T12:00:00Z");
    const teacher = users[1].id;

    expect(
      await joinCourse(database.db, courseId, teacher, { role: "teacher" }, time.now),
    ).toStrictEqual(ok());
    const addedAt = time.now();

    await other.saveSettings({
      courseId,
      expectedVersion: 1,
      settings: { ...settings, name: "Практика" },
    });
    const courseAudit = async () =>
      (await database.pool.query("select created_at,created_by,updated_at,updated_by from courses"))
        .rows[0];

    expect(await courseAudit()).toEqual({
      ...creation,
      updated_at: addedAt,
      updated_by: String(teacher),
    });

    time.set("2026-11-06T12:00:00Z");
    await owner.setStatus({ courseId, status: "open", expectedVersion: 2 });
    const changed = { updated_at: time.now(), updated_by: String(users[0].id) };

    expect(await courseAudit()).toEqual({ ...creation, ...changed });

    // Повторный перевод в уже текущее состояние не меняет аудит и версию.
    time.set("2026-11-06T18:00:00Z");
    expect(await other.setStatus({ courseId, status: "open", expectedVersion: 3 })).toEqual({
      version: 3,
    });
    expect(await courseAudit()).toEqual({ ...creation, ...changed });
    expect(await owner.get(courseId)).toMatchObject({ version: 3 });

    await owner.deleteCourse({ courseId, name: "Практика", expectedVersion: 3 });
    expect(await courseAudit()).toEqual({ ...creation, ...changed, updated_at: time.now() });
  }));

it("переименование сохраняет автора создания подгруппы", () =>
  withDatabase(async (database) => {
    const time = clock();
    const { owner, other, users } = await setup(database.db, time.now);
    const courseId = await owner.create(settings);

    time.set("2026-11-05T12:00:00Z");
    const teacher = users[1].id;

    expect(
      await joinCourse(database.db, courseId, teacher, { role: "teacher" }, time.now),
    ).toStrictEqual(ok());
    await other.addGroup({ courseId });
    const second = (await owner.roster(courseId)).groups[1].id;
    const addedAt = time.now();

    time.set("2026-11-06T12:00:00Z");
    await owner.renameGroup({ expectedVersion: 1, courseId, groupId: second, name: "Проект" });
    const changed = { updated_at: time.now(), updated_by: String(users[0].id) };

    time.set("2026-11-07T12:00:00Z");
    const input = { courseId, groupId: second, name: "Проект" };

    await other.renameGroup({ ...input, expectedVersion: 2 });
    await expect(other.renameGroup({ ...input, expectedVersion: 1 })).rejects.toMatchObject({
      code: "ROSTER_CHANGED",
    });
    await expect(
      other.deleteGroup({ courseId, groupId: second, expectedVersion: 1 }),
    ).rejects.toMatchObject({ code: "ROSTER_CHANGED" });
    const groupAudit = await database.pool.query(
      "select created_at,created_by,updated_at,updated_by from student_groups where id=$1",
      [second],
    );

    expect(groupAudit.rows).toEqual([
      { created_at: addedAt, created_by: String(teacher), ...changed },
    ]);
  }));

it("только смена подгруппы обновляет аудит участия", () =>
  withDatabase(async ({ db, pool }) => {
    const time = clock();
    const { owner, users } = await setup(db, time.now);
    const courseId = await owner.create(settings);

    await owner.addGroup({ courseId });
    const [first, second] = (await owner.roster(courseId)).groups;
    const student = users[1].id;
    const joined = time.now();

    expect(
      await joinCourse(db, courseId, student, { role: "student", groupId: first.id }, time.now),
    ).toStrictEqual(ok());
    const { students } = await owner.roster(courseId);

    async function checkAudit(updatedAt: Date) {
      const audit = await pool.query(
        `
        select created_at, created_by, updated_at, updated_by
        from memberships where id = $1
      `,
        [students[0].id],
      );

      expect(audit.rows).toEqual([
        {
          created_at: joined,
          created_by: String(student),
          updated_by: String(users[0].id),
          updated_at: updatedAt,
        },
      ]);
    }

    time.set("2026-11-07T12:00:00Z");
    await owner.moveStudents({ courseId, students, targetGroupId: second.id });
    await checkAudit(new Date("2026-11-07T12:00:00Z"));

    time.set("2026-11-08T12:00:00Z");
    await owner.moveStudents({
      courseId,
      students: (await owner.roster(courseId)).students,
      targetGroupId: second.id,
    });
    await checkAudit(new Date("2026-11-07T12:00:00Z"));
  }));

it("мягкое удаление сохраняет состав и записывает автора, время и версию", () =>
  withDatabase(async (database) => {
    const { owner, users, courseId } = await setupCourse(database.db);
    const [group] = (await owner.roster(courseId)).groups;

    expect(
      await joinCourse(
        database.db,
        courseId,
        users[1].id,
        { role: "student", groupId: group.id },
        now,
      ),
    ).toStrictEqual(ok());

    await owner.deleteCourse({ courseId, name: "Курс", expectedVersion: 1 });
    const audit = await database.pool.query(
      "select version,deleted_by,deleted_at,(select count(*) from memberships) as people,(select count(*) from student_groups) as groups from courses",
    );

    expect(audit.rows).toEqual([
      {
        version: 2,
        deleted_by: String(users[0].id),
        deleted_at: new Date("2026-10-10"),
        people: "2",
        groups: "1",
      },
    ]);
  }));

it("БД требует согласованных статуса, времени и автора удаления", () =>
  rollbackTest("repeatable read", async ({ db }) => {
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
