import { createFileRoute } from "@tanstack/react-router";
import { rosterQuery } from "../presentation/courses/client.ui.ts";
import { Teachers } from "../presentation/courses/teachers.ui.tsx";
import { handleCourseLoadError } from "./_authenticated.courses.$courseId.tsx";
import { useStaffCourse } from "./_authenticated.courses.$courseId._staff.tsx";

export const Route = createFileRoute("/_authenticated/courses/$courseId/_staff/teachers")({
  loader: ({ context }) =>
    context.queryClient.query(rosterQuery(context.course.id)).catch(handleCourseLoadError),
  component: TeachersPage,
});

function TeachersPage() {
  const course = useStaffCourse();

  return <Teachers course={course} />;
}
