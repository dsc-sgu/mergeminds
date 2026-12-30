import { createFileRoute } from "@tanstack/react-router";
import { rosterQuery } from "@/ui/courses/client.ui.ts";
import { Teachers } from "@/ui/courses/roster/teachers.ui.tsx";
import { handleCourseLoadError } from "@/routes/_authenticated/courses/$courseId/route.tsx";
import { useManageableCourse } from "@/routes/_authenticated/courses/$courseId/_management/route.tsx";

export const Route = createFileRoute("/_authenticated/courses/$courseId/_management/teachers")({
  loader: ({ context }) =>
    context.queryClient.query(rosterQuery(context.course.id)).catch(handleCourseLoadError),
  component: TeachersPage,
});

function TeachersPage() {
  const course = useManageableCourse();

  return <Teachers course={course} />;
}
