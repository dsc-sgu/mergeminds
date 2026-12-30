import { studentProfiles } from "./student-names.server.ts";
import { count, eq, sql } from "drizzle-orm";
import { users } from "../src/data/auth/schema.server.ts";
import { members } from "../src/data/courses/schema.server.ts";
import { listGroups } from "../src/data/courses/queries.server.ts";
import { ok, err } from "../src/modules/result/public.shared.ts";
import { connect } from "../src/modules/postgres/public.server.ts";
import { resolveSession } from "../src/use-cases/auth/resolve-session.server.ts";
import { createCourseUpdater } from "../src/use-cases/courses/support/course-access.server.ts";

export async function generate(
  databaseUrl: string,
  token: string | undefined,
  courseId: bigint,
  groupId: bigint,
  amount: number,
) {
  const { db, pool } = connect(databaseUrl);
  const now = () => new Date();

  try {
    const user = await resolveSession(db, token, now());

    if (!user) {
      return { status: 401, code: "UNAUTHORIZED" };
    }

    const result = await createCourseUpdater(db, now)(
      courseId,
      user.id,
      "teacher",
      async ({ tx, creation }) => {
        const courseGroups = await listGroups(tx, courseId);

        if (!courseGroups.some((group) => group.id === groupId)) {
          return err({ code: "ROSTER_CHANGED" });
        }

        const [usage] = await tx
          .select({ total: count() })
          .from(members)
          .where(eq(members.courseId, courseId));

        if (usage.total + amount > 5000) {
          return err({ code: "COURSE_LIMIT" });
        }

        // Резервируем ID сразу для всей партии, чтобы адреса не повторялись между курсами.
        const ids = await tx.execute<{ id: string }>(sql`
          select nextval(pg_get_serial_sequence('users', 'id')) as id
          from generate_series(1, ${amount})
        `);
        const profiles = studentProfiles(ids.rows.map(({ id }) => BigInt(id)));

        await tx
          .insert(users)
          .overridingSystemValue()
          .values(
            profiles.map((profile) => ({
              ...profile,
              createdAt: creation.createdAt,
              updatedAt: creation.createdAt,
            })),
          );

        await tx.insert(members).values(
          profiles.map(({ id }) => ({
            courseId,
            userId: id,
            role: "student" as const,
            groupId,
            ...creation,
          })),
        );

        return ok(amount);
      },
    );

    if (result.success) {
      return { status: 200, created: result.value };
    }

    const status = { NOT_FOUND: 404, FORBIDDEN: 403, ROSTER_CHANGED: 409, COURSE_LIMIT: 409 };

    const { code } = result.error;

    return { status: status[code], code };
  } finally {
    await pool.end();
  }
}
