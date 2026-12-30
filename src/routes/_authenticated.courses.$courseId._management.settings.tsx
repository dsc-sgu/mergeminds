import { createFileRoute } from "@tanstack/react-router";
import { CourseSettings } from "../ui/courses/settings/settings.ui.tsx";
import { useManageableCourse } from "./_authenticated.courses.$courseId._management.tsx";

export const Route = createFileRoute("/_authenticated/courses/$courseId/_management/settings")({
  component: CourseSettingsPage,
});

function CourseSettingsPage() {
  const course = useManageableCourse();

  return <CourseSettings course={course} />;
}
