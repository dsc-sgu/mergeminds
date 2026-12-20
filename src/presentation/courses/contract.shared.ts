import { oc } from "@orpc/contract";
import { z } from "zod";
import {
  id,
  summary,
  course,
  settings,
  roster,
  change,
} from "../../domain/courses/course.shared.ts";

const authenticated = oc.errors({ UNAUTHORIZED: {} });
const byId = authenticated.errors({ NOT_FOUND: {}, FORBIDDEN: {} });

export const coursesContract = {
  list: authenticated.output(summary.array()),
  create: authenticated.input(settings).output(id),
  get: byId.input(id).output(course),
  roster: byId.input(id).output(roster),
  change: byId
    .input(z.object({ id, change }))
    .output(z.object({ version: z.int().optional() }))
    .errors({
      STALE_COURSE: { status: 409 },
      NAME_CHANGED: { status: 409 },
      HAS_STUDENTS: { status: 409 },
      GROUP_EXISTS: { status: 409 },
      LAST_GROUP: { status: 409 },
      ROSTER_CHANGED: { status: 409 },
    }),
};
