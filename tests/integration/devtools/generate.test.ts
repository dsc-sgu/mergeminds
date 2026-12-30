import { assert, expect, it } from "vitest";
import { ok } from "../../../src/domain/result.shared.ts";
import { seedUsers } from "../../../src/use-cases/auth/seed-users.server.ts";
import { bindUseCases } from "../../../src/app/bind-use-cases.server.ts";
import { joinCourse } from "../../../src/use-cases/courses/join.server.ts";
import { isolatedDatabase } from "../../helpers/database.ts";
import { generate } from "../../../devtools/generate.server.ts";

it("генерирует студентов атомарно с аудитом и проверяет роль преподавателя", async () => {
  const database = await isolatedDatabase("devtools");
  const { db, url } = database;
  const now = () => new Date();
  const { auth, courses } = bindUseCases(db, now);

  try {
    await seedUsers(db, now());
    const [owner, other] = await auth.listUsers();
    const courseId = await courses.create(owner.id, {
      name: "Курс",
      emoji: "📚",
      description: "Тест",
    });
    const roster = await courses.roster(owner.id, courseId);

    if (!roster.success) {
      throw new Error(roster.error.code);
    }

    const groupId = roster.value.groups[0].id;

    await courses.addGroup(owner.id, { courseId });

    async function loginToken(userId: bigint) {
      const result = await auth.login(userId, undefined);

      assert(result.success);

      return result.value.token;
    }

    const ownerToken = await loginToken(owner.id);
    const otherToken = await loginToken(other.id);

    expect(await generate(url, undefined, courseId, groupId, 2)).toEqual({
      status: 401,
      code: "UNAUTHORIZED",
    });
    expect(await generate(url, otherToken, courseId, groupId, 2)).toEqual({
      status: 403,
      code: "FORBIDDEN",
    });
    expect(
      await joinCourse(db, courseId, other.id, { role: "student", groupId }, now),
    ).toStrictEqual(ok());
    expect(await generate(url, otherToken, courseId, groupId, 2)).toEqual({
      status: 403,
      code: "FORBIDDEN",
    });
    expect(await generate(url, ownerToken, courseId, 9999n, 2)).toEqual({
      status: 409,
      code: "ROSTER_CHANGED",
    });
    expect(await generate(url, ownerToken, 9999n, groupId, 2)).toEqual({
      status: 404,
      code: "NOT_FOUND",
    });

    await database.pool.query(
      "update memberships set role='teacher', group_id=null where user_id=$1 and course_id=$2",
      [other.id, courseId],
    );

    expect(await generate(url, otherToken, courseId, groupId, 2)).toEqual({
      status: 200,
      created: 2,
    });
    const { rows } = await database.pool.query(
      `select u.id, email, full_name, m.created_by, m.group_id, m.updated_at, u.created_at
       from users u join memberships m on m.user_id=u.id
       where m.course_id=$1 and m.role='student' order by u.id`,
      [courseId],
    );

    expect(rows).toHaveLength(2);
    expect(rows[0].full_name).not.toBe(rows[1].full_name);

    for (const row of rows) {
      expect(row.full_name).toMatch(/^[А-ЯЁ][а-яё]+ [А-ЯЁ][а-яё]+$/);
      expect(row.email).toMatch(/^[a-z]+\.[a-z]+\d+@example\.test$/);
      expect(row.email.endsWith(`${row.id}@example.test`)).toBe(true);

      expect(row.created_by).toBe(String(other.id));
      expect(row.group_id).toBe(String(groupId));
      expect(row.updated_at).toBeNull();
      expect(row.created_at).toBeInstanceOf(Date);
    }

    expect(rows[0].email).not.toBe(rows[1].email);
    await database.pool.query(
      `with added as (
         insert into users (full_name, email, created_at, updated_at)
         select 'Тестовый пользователь', 'limit-' || n || '@devtools.invalid', now(), now()
         from generate_series(1,4995) n returning id
       )
       insert into memberships (course_id,user_id,role,group_id,created_at,created_by)
       select $1,id,'student',$2,now(),$3 from added`,
      [courseId, groupId, other.id],
    );

    expect(await generate(url, otherToken, courseId, groupId, 2)).toEqual({
      status: 409,
      code: "COURSE_LIMIT",
    });
    expect(await generate(url, otherToken, courseId, groupId, 1)).toEqual({
      status: 200,
      created: 1,
    });
  } finally {
    await database.close();
  }
});
