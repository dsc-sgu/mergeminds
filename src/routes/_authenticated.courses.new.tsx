import { createFileRoute } from "@tanstack/react-router";
import { Stack, Title } from "@mantine/core";
import { NewCourseForm } from "../ui/courses/settings/form.ui.tsx";
import "../ui/courses/courses.css";

export const Route = createFileRoute("/_authenticated/courses/new")({
  component: () => (
    <Stack gap="lg" className="course-page">
      <Title order={2}>Создание курса</Title>
      <NewCourseForm />
    </Stack>
  ),
});
