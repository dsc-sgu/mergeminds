import { z } from "zod";
import { activeStatuses, groupName, settings } from "@/domain/courses/course.shared.ts";
import { id } from "@/domain/id.shared.ts";

const status = z.enum(activeStatuses);
const role = z.enum(["owner", "teacher", "student"]);

export const summary = z.object({ id, name: z.string(), emoji: z.string(), status, role });
export const course = z.union([
  summary.extend({
    role: z.enum(["owner", "teacher"]),
    version: z.number(),
    description: z.string(),
    hasStudents: z.boolean(),
  }),
  summary.extend({ role: z.literal("student"), status: z.literal("draft") }),
  summary.extend({
    role: z.literal("student"),
    status: z.literal("open"),
    description: z.string(),
  }),
]);
export const version = z.int().positive().max(2147483647);
const participant = z.object({ id, version, fullName: z.string(), email: z.string() });

export const roster = z.object({
  groups: z.array(z.object({ id, version, name: z.string() })),
  teachers: z.array(participant.extend({ role: z.enum(["owner", "teacher"]) })),
  students: z.array(participant.extend({ groupId: id })),
});
const students = z.array(z.object({ id, groupId: id, version })).nonempty();

export const saveSettingsInput = z.object({ courseId: id, settings, expectedVersion: version });
export const setStatusInput = z.object({ courseId: id, status, expectedVersion: version });
export const deleteCourseInput = z.object({
  courseId: id,
  name: z.string(),
  expectedVersion: version,
});

export const addGroupInput = z.object({ courseId: id });
export const renameGroupInput = z.object({
  courseId: id,
  expectedVersion: version,
  groupId: id,
  name: groupName,
});
export const deleteGroupInput = z.object({ courseId: id, expectedVersion: version, groupId: id });

export const removeTeacherInput = z.object({
  courseId: id,
  membershipId: id,
  expectedVersion: version,
});
export const moveStudentsInput = z.object({ courseId: id, students, targetGroupId: id });
export const removeStudentsInput = z.object({ courseId: id, students });
