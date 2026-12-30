import { createFileRoute } from "@tanstack/react-router";
import { Alert } from "@mantine/core";
import { Markdown } from "@/modules/markdown/public.ui.ts";
import { useCourse } from "@/routes/_authenticated/courses/$courseId/route.tsx";

export const Route = createFileRoute("/_authenticated/courses/$courseId/")({
  component: CourseOverview,
});

function CourseOverview() {
  const course = useCourse();

  if ("description" in course) {
    return <Markdown source={course.description} />;
  }

  return (
    <Alert color="gray" title="Курс готовится">
      Содержимое появится, когда преподаватель откроет курс.
    </Alert>
  );
}
