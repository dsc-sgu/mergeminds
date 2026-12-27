import { createFileRoute } from "@tanstack/react-router";
import { CourseSettings } from "../presentation/courses/settings.ui.tsx";
import { useStaffCourse } from "./_authenticated.courses.$courseId._staff.tsx";

export const Route = createFileRoute("/_authenticated/courses/$courseId/_staff/settings")({
  component: CourseSettingsPage,
});

function CourseSettingsPage() {
  const course = useStaffCourse();

  return <CourseSettings course={course} />;
}
