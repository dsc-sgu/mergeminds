import { createFileRoute } from "@tanstack/react-router";
import { ORPCError } from "@orpc/client";
import type { CourseOutputs } from "../presentation/courses/client.ui.ts";
import { useCourse } from "./_authenticated.courses.$courseId.tsx";

function requireCourseManagementAccess(course: CourseOutputs["get"]) {
  if (course.role === "student") {
    throw new ORPCError("FORBIDDEN");
  }

  return course;
}

export const Route = createFileRoute("/_authenticated/courses/$courseId/_management")({
  beforeLoad: ({ context }) => ({ course: requireCourseManagementAccess(context.course) }),
});

export function useManageableCourse() {
  return requireCourseManagementAccess(useCourse());
}
