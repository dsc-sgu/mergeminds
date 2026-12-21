import { settings } from "../../domain/courses/course.shared.ts";
import { id } from "../../domain/id.shared.ts";
import { oc } from "@orpc/contract";
import { z } from "zod";
import {
  addGroupInput,
  course,
  deleteCourseInput,
  deleteGroupInput,
  moveStudentsInput,
  removeStudentsInput,
  removeTeacherInput,
  renameGroupInput,
  roster,
  saveSettingsInput,
  setStatusInput,
  summary,
  version,
} from "./schemas.shared.ts";

const authenticated = oc.errors({ UNAUTHORIZED: {} });
const byId = authenticated.errors({ NOT_FOUND: {}, FORBIDDEN: {} });
const versionResult = z.object({ version });
const okResult = z.object({ ok: z.literal(true) });

export const coursesContract = {
  list: authenticated.output(summary.array()),
  create: authenticated.input(settings).output(id),
  get: byId.input(id).output(course),
  roster: byId.input(id).output(roster),
  saveSettings: byId
    .input(saveSettingsInput)
    .output(versionResult)
    .errors({ STALE_COURSE: { status: 409 } }),
  setStatus: byId
    .input(setStatusInput)
    .output(versionResult)
    .errors({
      STALE_COURSE: { status: 409 },
      HAS_STUDENTS: { status: 409 },
    }),
  deleteCourse: byId
    .input(deleteCourseInput)
    .output(versionResult)
    .errors({
      NAME_CHANGED: { status: 409 },
      STALE_COURSE: { status: 409 },
    }),
  addGroup: byId.input(addGroupInput).output(okResult),
  renameGroup: byId
    .input(renameGroupInput)
    .output(okResult)
    .errors({
      ROSTER_CHANGED: { status: 409 },
      GROUP_EXISTS: { status: 409 },
    }),
  deleteGroup: byId
    .input(deleteGroupInput)
    .output(okResult)
    .errors({
      ROSTER_CHANGED: { status: 409 },
      LAST_GROUP: { status: 409 },
      HAS_STUDENTS: { status: 409 },
    }),
  removeTeacher: byId
    .input(removeTeacherInput)
    .output(okResult)
    .errors({ ROSTER_CHANGED: { status: 409 } }),
  moveStudents: byId
    .input(moveStudentsInput)
    .output(okResult)
    .errors({ ROSTER_CHANGED: { status: 409 } }),
  removeStudents: byId
    .input(removeStudentsInput)
    .output(okResult)
    .errors({ ROSTER_CHANGED: { status: 409 } }),
};
