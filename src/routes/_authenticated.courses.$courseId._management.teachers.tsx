import { createFileRoute } from "@tanstack/react-router";
import { rosterQuery } from "../ui/courses/client.ui.ts";
import { Teachers } from "../ui/courses/roster/teachers.ui.tsx";
import { handleCourseLoadError } from "./_authenticated.courses.$courseId.tsx";
import { useManageableCourse } from "./_authenticated.courses.$courseId._management.tsx";

export const Route = createFileRoute("/_authenticated/courses/$courseId/_management/teachers")({
  loader: ({ context }) =>
    context.queryClient.query(rosterQuery(context.course.id)).catch(handleCourseLoadError),
  component: TeachersPage,
});

function TeachersPage() {
  const course = useManageableCourse();

  return <Teachers course={course} />;
}
