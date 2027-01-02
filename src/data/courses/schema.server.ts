import { and, or, eq, inArray, isNull, isNotNull } from "drizzle-orm";
import { bigint, text, check, unique, uniqueIndex, foreignKey, index } from "drizzle-orm/pg-core";
import { users } from "../auth/schema.server.ts";
import { defineTable } from "../define-table.server.ts";

export const courses = defineTable(
  "courses",
  { create: "user", update: "user", softDelete: "user", versioned: true },
  {
    name: text().notNull(),
    emoji: text().notNull(),
    description: text().notNull(),
    status: text({ enum: ["draft", "open", "deleted"] })
      .notNull()
      .default("draft"),
  },
  (t) => [
    check(
      "course_state",
      or(
        and(inArray(t.status, ["draft", "open"]), isNull(t.deletedAt)),
        and(eq(t.status, "deleted"), isNotNull(t.deletedAt)),
      )!,
    ),
  ],
);
const courseId = () =>
  bigint("course_id", { mode: "bigint" })
    .notNull()
    .references(() => courses.id);

export const GROUP_NAME_UNIQUE_CONSTRAINT = "student_groups_course_id_name_key_unique";
export const MEMBER_GROUP_FK_CONSTRAINT =
  "memberships_course_id_group_id_student_groups_course_id_id_fkey";

export const groups = defineTable(
  "student_groups",
  { create: "user", update: "user", versioned: true },
  {
    courseId: courseId(),
    name: text().notNull(),
    nameKey: text("name_key").notNull(),
  },
  (t) => [
    unique().on(t.courseId, t.id),
    unique(GROUP_NAME_UNIQUE_CONSTRAINT).on(t.courseId, t.nameKey),
  ],
);
export const members = defineTable(
  "memberships",
  { create: "user", update: "user", versioned: true },
  {
    courseId: courseId(),
    userId: bigint("user_id", { mode: "bigint" })
      .notNull()
      .references(() => users.id),
    role: text({ enum: ["owner", "teacher", "student"] }).notNull(),
    groupId: bigint("group_id", { mode: "bigint" }),
  },
  (t) => [
    unique().on(t.userId, t.courseId),
    index("members_by_course").on(t.courseId, t.groupId),
    uniqueIndex("one_owner").on(t.courseId).where(eq(t.role, "owner")),
    foreignKey({
      name: MEMBER_GROUP_FK_CONSTRAINT,
      columns: [t.courseId, t.groupId],
      foreignColumns: [groups.courseId, groups.id],
    }),
    check(
      "student_group",
      or(
        and(inArray(t.role, ["owner", "teacher"]), isNull(t.groupId)),
        and(eq(t.role, "student"), isNotNull(t.groupId)),
      )!,
    ),
  ],
);
