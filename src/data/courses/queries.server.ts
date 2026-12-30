import { err, ok, type Result } from "../../domain/result.shared.ts";
import { inArray, and, eq, ne, or } from "drizzle-orm";
import {
  isPostgresError,
  type Db,
  type Transaction,
} from "../../modules/postgres/public.server.ts";
import {
  normalizeGroupName,
  activeStatuses,
  type ActiveStatus,
  type Participation,
  type Settings,
} from "../../domain/courses/course.shared.ts";
import type { CreationAudit, UpdateAudit } from "../audit.server.ts";
import { updateVersioned } from "../versioning.server.ts";
import { users } from "../auth/schema.server.ts";
import {
  courses,
  groups,
  members,
  GROUP_NAME_UNIQUE_CONSTRAINT,
  MEMBER_GROUP_FK_CONSTRAINT,
} from "./schema.server.ts";

type InsertMemberResult = Result<{ membershipId: bigint }, { code: "ALREADY_MEMBER" }>;

export function isMemberGroupForeignKeyError(error: unknown) {
  return isPostgresError(error, "23503", MEMBER_GROUP_FK_CONSTRAINT);
}

export function isGroupNameConflictError(error: unknown) {
  return isPostgresError(error, "23505", GROUP_NAME_UNIQUE_CONSTRAINT);
}

export async function listCourses(db: Db, userId: bigint) {
  const rows = await db
    .select({
      id: courses.id,
      name: courses.name,
      emoji: courses.emoji,
      status: courses.status,
      role: members.role,
    })
    .from(courses)
    .innerJoin(members, eq(courses.id, members.courseId))
    .where(and(eq(members.userId, userId), inArray(courses.status, activeStatuses)))
    .orderBy(courses.id);

  // Drizzle не сужает тип status по условию inArray в WHERE.
  return rows as Array<(typeof rows)[number] & { status: ActiveStatus }>;
}

export async function insertCourse(tx: Transaction, input: Settings, creation: CreationAudit) {
  const [course] = await tx
    .insert(courses)
    .values({ ...input, ...creation })
    .returning({ id: courses.id });

  return course.id;
}

export async function insertMember(
  tx: Transaction,
  courseId: bigint,
  userId: bigint,
  participation: Participation,
  creation: CreationAudit,
): Promise<InsertMemberResult> {
  const [row] = await tx
    .insert(members)
    .values({ courseId, userId, ...participation, ...creation })
    .onConflictDoNothing({ target: [members.userId, members.courseId] })
    .returning({ id: members.id });

  if (!row) {
    return err({ code: "ALREADY_MEMBER" });
  }

  return ok({ membershipId: row.id });
}

export async function insertGroup(
  tx: Transaction,
  courseId: bigint,
  name: string,
  creation: CreationAudit,
) {
  await tx
    .insert(groups)
    .values({ ...creation, courseId, name, nameKey: normalizeGroupName(name) });
}

export async function findCourseForUpdate(tx: Transaction, courseId: bigint) {
  const [row] = await tx
    .select({
      id: courses.id,
      name: courses.name,
      status: courses.status,
      version: courses.version,
    })
    .from(courses)
    .where(and(eq(courses.id, courseId), ne(courses.status, "deleted")))
    .for("update");

  return row ?? null;
}

export async function findMembership(db: Db, courseId: bigint, userId: bigint) {
  const [row] = await db
    .select({
      id: members.id,
      role: members.role,
      groupId: members.groupId,
    })
    .from(members)
    .where(and(eq(members.courseId, courseId), eq(members.userId, userId)));

  return row ?? null;
}

// Один снимок курса и участия для чтения без блокировки.
export async function findCourseWithMembership(db: Db, courseId: bigint, userId: bigint) {
  const [row] = await db
    .select({
      course: {
        id: courses.id,
        name: courses.name,
        emoji: courses.emoji,
        description: courses.description,
        status: courses.status,
        version: courses.version,
      },
      member: {
        id: members.id,
        role: members.role,
      },
    })
    .from(courses)
    .leftJoin(members, and(eq(members.courseId, courses.id), eq(members.userId, userId)))
    .where(and(eq(courses.id, courseId), ne(courses.status, "deleted")));

  return row ?? null;
}

export async function findGroup(db: Db, courseId: bigint, groupId: bigint) {
  const [row] = await db
    .select({ id: groups.id, name: groups.name })
    .from(groups)
    .where(and(eq(groups.courseId, courseId), eq(groups.id, groupId)));

  return row ?? null;
}

export async function hasOtherGroup(db: Db, courseId: bigint, excludedGroupId: bigint) {
  const [row] = await db
    .select({ id: groups.id })
    .from(groups)
    .where(and(eq(groups.courseId, courseId), ne(groups.id, excludedGroupId)))
    .limit(1);

  return !!row;
}

export async function hasStudents(db: Db, courseId: bigint, groupId?: bigint) {
  const [student] = await db
    .select({ id: members.id })
    .from(members)
    .where(
      and(
        eq(members.courseId, courseId),
        eq(members.role, "student"),
        groupId ? eq(members.groupId, groupId) : undefined,
      ),
    )
    .limit(1);

  return !!student;
}

export async function listGroups(db: Db, courseId: bigint) {
  const rows = await db
    .select({ id: groups.id, name: groups.name })
    .from(groups)
    .where(eq(groups.courseId, courseId))
    .orderBy(groups.id);

  return rows;
}

type Participant = { id: bigint; fullName: string; email: string };
type CourseRoster = {
  groups: { id: bigint; name: string }[];
  teachers: (Participant & { role: "owner" | "teacher" })[];
  students: (Participant & { groupId: bigint })[];
};

export async function readRoster(db: Db, courseId: bigint): Promise<CourseRoster> {
  const people = await db
    .select({
      id: members.id,
      role: members.role,
      groupId: members.groupId,
      fullName: users.fullName,
      email: users.email,
    })
    .from(members)
    .innerJoin(users, eq(users.id, members.userId))
    .where(eq(members.courseId, courseId))
    .orderBy(members.id);
  const roster: CourseRoster = {
    groups: await listGroups(db, courseId),
    students: [],
    teachers: [],
  };

  for (const { role, groupId, ...person } of people) {
    if (role === "student") {
      roster.students.push({ ...person, groupId: groupId! });
    } else {
      roster.teachers.push({ ...person, role });
    }
  }

  return roster;
}

export function saveSettings(
  tx: Transaction,
  courseId: bigint,
  expectedVersion: number,
  input: Settings,
  update: UpdateAudit,
) {
  return updateVersioned(tx, courses, courseId, expectedVersion, { ...input, ...update });
}

export function setStatus(
  tx: Transaction,
  courseId: bigint,
  expectedVersion: number,
  status: "draft" | "open",
  update: UpdateAudit,
) {
  return updateVersioned(tx, courses, courseId, expectedVersion, { status, ...update });
}

export function markDeleted(
  tx: Transaction,
  courseId: bigint,
  expectedVersion: number,
  update: UpdateAudit,
) {
  return updateVersioned(tx, courses, courseId, expectedVersion, {
    status: "deleted",
    ...update,
    deletedBy: update.updatedBy,
    deletedAt: update.updatedAt,
  });
}

export async function renameGroup(
  tx: Transaction,
  courseId: bigint,
  groupId: bigint,
  name: string,
  update: UpdateAudit,
) {
  await tx
    .update(groups)
    .set({ name, nameKey: normalizeGroupName(name), ...update })
    .where(and(eq(groups.courseId, courseId), eq(groups.id, groupId)));
}

export async function deleteGroup(tx: Transaction, courseId: bigint, groupId: bigint) {
  await tx.delete(groups).where(and(eq(groups.courseId, courseId), eq(groups.id, groupId)));
}

export function selectedStudents(tx: Transaction, courseId: bigint, membershipIds: bigint[]) {
  return tx
    .select({ id: members.id, groupId: members.groupId })
    .from(members)
    .where(
      and(
        eq(members.courseId, courseId),
        eq(members.role, "student"),
        inArray(members.id, membershipIds),
      ),
    );
}

export async function moveStudents(
  tx: Transaction,
  courseId: bigint,
  students: { id: bigint; groupId: bigint }[],
  targetGroupId: bigint,
  update: UpdateAudit,
) {
  const selection = or(
    ...students.map(({ id, groupId }) => and(eq(members.id, id), eq(members.groupId, groupId))),
  );

  // Drizzle пропускает пустой or() в WHERE.
  if (!selection) {
    return 0;
  }

  const result = await tx
    .update(members)
    .set({ groupId: targetGroupId, ...update })
    .where(and(eq(members.courseId, courseId), eq(members.role, "student"), selection));

  return result.rowCount;
}

export async function removeMembers(tx: Transaction, membershipIds: bigint[]) {
  await tx.delete(members).where(inArray(members.id, membershipIds));
}

export async function removeTeacher(
  tx: Transaction,
  courseId: bigint,
  membershipId: bigint,
): Promise<Result<void, { code: "ROSTER_CHANGED" }>> {
  const [removed] = await tx
    .delete(members)
    .where(
      and(
        eq(members.id, membershipId),
        eq(members.courseId, courseId),
        eq(members.role, "teacher"),
      ),
    )
    .returning({ id: members.id });

  return removed ? ok() : err({ code: "ROSTER_CHANGED" });
}
