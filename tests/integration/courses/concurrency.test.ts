import { err, ok } from "@/modules/result/public.shared.ts";
import { expect, it } from "vitest";
import { joinCourse } from "@/use-cases/courses/join.server.ts";
import { isolatedDatabase } from "@tests/helpers/database";
import { now, setup, setupCourse, withDatabase } from "@tests/fixtures/courses";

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

it("из двух одновременных удалений подгрупп проходит только одно", () =>
  withDatabase(async (database) => {
    const { owner, courseId } = await setupCourse(database.db);
    const { owner: second } = await setup(database.db);

    await owner.addGroup({ courseId });
    const { groups } = await owner.roster(courseId);
    const results = await Promise.allSettled(
      groups.map(({ id: groupId }, i) =>
        (i ? owner : second).deleteGroup({ expectedVersion: 1, courseId, groupId }),
      ),
    );

    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results).toContainEqual(
      expect.objectContaining({ reason: expect.objectContaining({ code: "LAST_GROUP" }) }),
    );
    expect((await owner.roster(courseId)).groups).toHaveLength(1);
  }));

it("вступление и возврат в подготовку учитывают порядок блокировки курса", () =>
  withDatabase(async (database) => {
    const { owner, users, courseId } = await setupCourse(database.db);
    const { owner: second } = await setup(database.db);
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

    expect(joined).toStrictEqual({ status: "fulfilled", value: ok() });
    if (returned.status === "rejected") {
      expect(returned.reason).toMatchObject({ code: "HAS_STUDENTS" });
    }

    const currentCourse = await owner.get(courseId);

    expect(currentCourse).toMatchObject({
      status: returned.status === "fulfilled" ? "draft" : "open",
      hasStudents: true,
      version: returned.status === "fulfilled" ? 3 : 2,
    });
  }));

it("параллельное вступление с разными ролями создаёт одно участие", () =>
  withDatabase(async (database) => {
    const { owner, users, courseId } = await setupCourse(database.db);
    const [first] = (await owner.roster(courseId)).groups;

    const joinResults = await Promise.all([
      joinCourse(database.db, courseId, users[1].id, { role: "student", groupId: first.id }, now),
      joinCourse(database.db, courseId, users[1].id, { role: "teacher" }, now),
    ]);

    expect(joinResults).toContainEqual(ok());
    expect(joinResults).toContainEqual(err({ code: "ALREADY_MEMBER" }));
    const membershipRows = await database.pool.query(
      "select role, group_id from memberships where course_id = $1 and user_id = $2",
      [courseId, users[1].id],
    );

    expect(membershipRows.rows).toHaveLength(1);
  }));

it("параллельное добавление подгрупп пропускает занятые номера", () =>
  withDatabase(async (database) => {
    const { owner, courseId } = await setupCourse(database.db);
    const { owner: ownerSecond } = await setup(database.db);
    const [first] = (await owner.roster(courseId)).groups;

    await owner.renameGroup({
      expectedVersion: 1,
      courseId,
      groupId: first.id,
      name: "Подгруппа 2",
    });
    await Promise.all([owner.addGroup({ courseId }), ownerSecond.addGroup({ courseId })]);
    expect((await owner.roster(courseId)).groups.map((g) => g.name)).toEqual([
      "Подгруппа 2",
      "Подгруппа 3",
      "Подгруппа 4",
    ]);
  }));

it("при одновременном выборе одного имени переименовывается одна подгруппа", () =>
  withDatabase(async (database) => {
    const { owner, courseId } = await setupCourse(database.db);
    const { owner: ownerSecond } = await setup(database.db);

    await owner.addGroup({ courseId });
    const [firstGroup, secondGroup] = (await owner.roster(courseId)).groups;
    const renameResults = await Promise.allSettled([
      owner.renameGroup({ expectedVersion: 1, courseId, groupId: firstGroup.id, name: "Практика" }),
      ownerSecond.renameGroup({
        expectedVersion: 1,
        courseId,
        groupId: secondGroup.id,
        name: " практика ",
      }),
    ]);

    expect(renameResults.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(renameResults).toContainEqual(
      expect.objectContaining({
        status: "rejected",
        reason: expect.objectContaining({ code: "GROUP_EXISTS", status: 409 }),
      }),
    );
  }));

it("после ожидания блокировки снятый преподаватель не может добавить подгруппу", () =>
  withDatabase(async (database) => {
    const { other, users, courseId } = await setupCourse(database.db);
    const { other: otherSecond } = await setup(database.db);

    expect(
      await joinCourse(database.db, courseId, users[1].id, { role: "teacher" }, now),
    ).toStrictEqual(ok());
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
  }));

it("после ожидания блокировки добавление подгруппы видит удаление курса", () =>
  withDatabase(async (database) => {
    const { owner, users, courseId } = await setupCourse(database.db);

    await expect(
      whileLocked(
        database,
        courseId,
        () => owner.addGroup({ courseId }),
        async (query) => {
          await query(
            "update courses set status = 'deleted', deleted_at = $2, deleted_by = $3, updated_at = $2, updated_by = $3 where id = $1",
            [courseId, now(), users[0].id],
          );
        },
      ),
    ).rejects.toMatchObject({ code: "NOT_FOUND", status: 404 });
  }));

it("состав и подгруппы читаются из одного снимка при переводе студента", () =>
  withDatabase(async (database) => {
    const { owner, users, courseId } = await setupCourse(database.db);

    await owner.addGroup({ courseId });

    const [first, second] = (await owner.roster(courseId)).groups;

    expect(
      await joinCourse(
        database.db,
        courseId,
        users[1].id,
        { role: "student", groupId: first.id },
        now,
      ),
    ).toStrictEqual(ok());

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
  }));

it("из двух одновременных переименований одной версии проходит только одно", () =>
  withDatabase(async (database) => {
    const { owner, courseId } = await setupCourse(database.db);
    const { owner: second } = await setup(database.db);
    const [group] = (await owner.roster(courseId)).groups;
    const input = { courseId, groupId: group.id, expectedVersion: 1 };

    const results = await Promise.allSettled([
      owner.renameGroup({ ...input, name: "А" }),
      second.renameGroup({ ...input, name: "Б" }),
    ]);

    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results).toContainEqual(
      expect.objectContaining({
        reason: expect.objectContaining({ code: "ROSTER_CHANGED", status: 409 }),
      }),
    );
    expect((await owner.roster(courseId)).groups).toEqual([
      { ...group, version: 2, name: results[0].status === "fulfilled" ? "А" : "Б" },
    ]);
  }));
