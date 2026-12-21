import { createFileRoute } from "@tanstack/react-router";
import { Stack, Title } from "@mantine/core";
import { CourseForm } from "../presentation/courses/form.ui.tsx";

export const Route = createFileRoute("/_authenticated/courses/new")({
  component: () => (
    <Stack gap="lg" maw={760} mx="auto">
      <Title order={2}>Создание курса</Title>
      <CourseForm />
    </Stack>
  ),
});
