import { createFileRoute } from "@tanstack/react-router";
import { Stack, Title } from "@mantine/core";
import { NewCourseForm } from "../presentation/courses/form.ui.tsx";
import "../presentation/courses/courses.css";

export const Route = createFileRoute("/_authenticated/courses/new")({
  component: () => (
    <Stack gap="lg" className="course-page">
      <Title order={2}>Создание курса</Title>
      <NewCourseForm />
    </Stack>
  ),
});
