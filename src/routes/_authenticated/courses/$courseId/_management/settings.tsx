import { createFileRoute } from "@tanstack/react-router";
import { CourseSettings } from "@/ui/courses/settings/settings.ui.tsx";
import { useManageableCourse } from "@/routes/_authenticated/courses/$courseId/_management/route.tsx";

export const Route = createFileRoute("/_authenticated/courses/$courseId/_management/settings")({
  component: CourseSettingsPage,
});

function CourseSettingsPage() {
  const course = useManageableCourse();

  return <CourseSettings course={course} />;
}
