import {
  normalizeGroupName,
  type Change,
  type Course,
  type CourseActions,
  type Failure,
} from "../../domain/courses/course.shared.ts";
import { inTransaction, type Db, type Transaction } from "../../modules/postgres/public.server.ts";
import type { UpdateAudit } from "../../data/audit.server.ts";
import * as data from "../../data/courses/queries.server.ts";

async function accessFor(tx: Transaction, userId: bigint, courseId: bigint) {
  const row = await data.findCourseWithMembership(tx, courseId, userId);

  if (!row || row.course.status === "deleted") {
    return "NOT_FOUND";
  }

  if (!row.member) {
    return "FORBIDDEN";
  }

  return { course: { ...row.course, status: row.course.status }, member: row.member };
}

export function courseActions(db: Db, now: () => Date): CourseActions {
  return {
    list: (userId) => data.listCourses(db, userId),
    create: (userId, input) =>
      inTransaction(db, async (tx) => {
        const creation = { createdAt: now(), createdBy: userId };
        const courseId = await data.insertCourse(tx, input, creation);
        const owner = await data.insertMember(tx, courseId, userId, { role: "owner" }, creation);

        if (!owner.success) {
          throw new Error(`Неожиданный конфликт участия владельца для курса ${courseId}`);
        }

        await data.insertGroup(tx, courseId, "Подгруппа 1", creation);

        return courseId;
      }),
    get: (userId, courseId) =>
      inTransaction(db, async (tx): Promise<Course | Failure> => {
        const access = await accessFor(tx, userId, courseId);

        if (typeof access === "string") {
          return access;
        }

        const {
          course: { name, emoji, status, description, version },
          member: { role },
        } = access;
        const common = { id: courseId, name, emoji };

        if (role === "student") {
          return status === "draft"
            ? { ...common, role, status }
            : { ...common, role, status, description };
        }

        return {
          ...common,
          role,
          status,
          description,
          version,
          hasStudents: await data.hasStudents(tx, courseId),
        };
      }),
    roster: (userId, courseId) =>
      inTransaction(db, async (tx) => {
        const access = await accessFor(tx, userId, courseId);

        if (typeof access === "string") {
          return access;
        }

        if (access.member.role === "student") {
          return "FORBIDDEN";
        }

        const roster = await data.readRoster(tx, courseId);
        // При READ COMMITTED состав мог измениться между запросами.
        const latest = await accessFor(tx, userId, courseId);

        if (typeof latest === "string") {
          return latest;
        }

        return latest.member.id === access.member.id ? roster : "FORBIDDEN";
      }),
    change: async (userId, courseId, input): Promise<{ version?: number } | Failure> => {
      try {
        return await inTransaction(db, async (tx): Promise<{ version?: number } | Failure> => {
          const course = await data.findCourseForUpdate(tx, courseId);

          if (!course) {
            return "NOT_FOUND";
          }

          const member = await data.findMembership(tx, courseId, userId);

          if (!member) {
            return "FORBIDDEN";
          }

          if (
            member.role === "student" ||
            (member.role !== "owner" &&
              (input.action === "delete" || input.action === "removeTeacher"))
          ) {
            return "FORBIDDEN";
          }

          const update = { updatedAt: now(), updatedBy: userId };

          switch (input.action) {
            case "save": {
              const updated = await data.saveSettings(
                tx,
                courseId,
                input.version,
                input.settings,
                update,
              );

              return updated.success ? { version: updated.version } : "STALE_COURSE";
            }

            case "state": {
              if (input.status === course.status) {
                return input.version === course.version
                  ? { version: course.version }
                  : "STALE_COURSE";
              }

              if (input.status === "draft" && (await data.hasStudents(tx, courseId))) {
                return "HAS_STUDENTS";
              }

              const updated = await data.setStatus(
                tx,
                courseId,
                input.version,
                input.status,
                update,
              );

              return updated.success ? { version: updated.version } : "STALE_COURSE";
            }

            case "delete": {
              if (input.name.toLowerCase() !== course.name.toLowerCase()) {
                return "NAME_CHANGED";
              }

              const updated = await data.markDeleted(tx, courseId, input.version, update);

              return updated.success ? { version: updated.version } : "STALE_COURSE";
            }

            case "addGroup":
            case "renameGroup":
            case "deleteGroup":
              return editGroups(tx, courseId, input, update);
            case "removeTeacher":
              return (await data.removeTeacher(tx, courseId, input.membershipId)).length
                ? {}
                : "ROSTER_CHANGED";
            case "move":
            case "remove":
              return editStudents(tx, courseId, input, update);
          }
        });
      } catch (error) {
        if (input.action === "renameGroup" && data.isGroupNameConflictError(error)) {
          return "GROUP_EXISTS";
        }

        throw error;
      }
    },
  };
}

async function editGroups(
  tx: Transaction,
  courseId: bigint,
  input: Extract<Change, { action: "addGroup" | "renameGroup" | "deleteGroup" }>,
  update: UpdateAudit,
): Promise<{ version?: number } | Failure> {
  if (input.action === "addGroup") {
    const groups = await data.listGroups(tx, courseId);
    const names = new Set(groups.map((g) => normalizeGroupName(g.name)));
    let n = groups.length + 1;

    while (names.has(normalizeGroupName(`Подгруппа ${n}`))) {
      n++;
    }

    await data.insertGroup(tx, courseId, `Подгруппа ${n}`, {
      createdAt: update.updatedAt,
      createdBy: update.updatedBy,
    });

    return {};
  }

  const group = await data.findGroup(tx, courseId, input.groupId);

  if (!group) {
    return "ROSTER_CHANGED";
  }

  if (input.action === "renameGroup") {
    if (group.name !== input.name) {
      await data.renameGroup(tx, courseId, group.id, input.name, update);
    }

    return {};
  }

  if (!(await data.hasOtherGroup(tx, courseId, group.id))) {
    return "LAST_GROUP";
  }

  if (await data.hasStudents(tx, courseId, group.id)) {
    return "HAS_STUDENTS";
  }

  await data.deleteGroup(tx, courseId, group.id);

  return {};
}

async function editStudents(
  tx: Transaction,
  courseId: bigint,
  input: Extract<Change, { action: "move" | "remove" }>,
  update: UpdateAudit,
): Promise<{ version?: number } | Failure> {
  const membershipIds = input.students.map((s) => s.id);
  const rows = await data.selectedStudents(tx, courseId, membershipIds);
  const current = new Map(rows.map((row) => [row.id, row.groupId]));

  if (
    rows.length !== membershipIds.length ||
    input.students.some((s) => current.get(s.id) !== s.groupId)
  ) {
    return "ROSTER_CHANGED";
  }

  if (input.action === "remove") {
    await data.removeMembers(tx, membershipIds);

    return {};
  }

  if (!(await data.findGroup(tx, courseId, input.target))) {
    return "ROSTER_CHANGED";
  }

  await data.moveStudents(tx, membershipIds, input.target, update);

  return {};
}
