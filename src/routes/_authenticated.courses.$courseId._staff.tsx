import { createFileRoute } from "@tanstack/react-router";
import { ORPCError } from "@orpc/client";
import type { CourseOutputs } from "../presentation/courses/client.ui.ts";
import { useCourse } from "./_authenticated.courses.$courseId.tsx";

function requireStaff(course: CourseOutputs["get"]) {
  if (course.role === "student") {
    throw new ORPCError("FORBIDDEN");
  }

  return course;
}

export const Route = createFileRoute("/_authenticated/courses/$courseId/_staff")({
  beforeLoad: ({ context }) => ({ course: requireStaff(context.course) }),
});

export function useStaffCourse() {
  return requireStaff(useCourse());
}
