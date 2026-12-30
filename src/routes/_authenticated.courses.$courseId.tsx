import { createFileRoute, notFound, Outlet, useLocation } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ORPCError } from "@orpc/client";
import { Alert, Group, Stack, Tabs, Title, Text } from "@mantine/core";
import { BookOpenIcon } from "@phosphor-icons/react";
import { urlId } from "../presentation/url-id.ui.ts";
import { courseQuery, courseBreadcrumb } from "../presentation/courses/client.ui.ts";
import { getCourseManagementSections } from "../presentation/courses/sections.ui.ts";
import { Draft } from "../presentation/courses/status.ui.tsx";
import "../presentation/courses/courses.css";

export const Route = createFileRoute("/_authenticated/courses/$courseId")({
  beforeLoad: async ({ params: { courseId }, context: { queryClient } }) => {
    if (!urlId.safeParse(courseId).success) {
      throw notFound();
    }

    const course = await queryClient
      .query(courseQuery(BigInt(courseId)))
      .catch(handleCourseLoadError);

    return { course };
  },
  loader: ({ context }) => context.course,
  errorComponent: ({ error }) => (
    <Alert color="red">
      {error instanceof ORPCError && error.code === "FORBIDDEN"
        ? "Нет доступа"
        : "Не удалось загрузить курс"}
    </Alert>
  ),
  component: CourseLayout,
});

export function handleCourseLoadError(error: unknown): never {
  if (error instanceof ORPCError && error.code === "NOT_FOUND") {
    throw notFound();
  }

  throw error;
}

export function useCourse() {
  const { course } = Route.useRouteContext();

  return useSuspenseQuery({ ...courseQuery(course.id), refetchOnMount: false }).data;
}

function CourseLayout() {
  const course = useCourse();
  const navigate = Route.useNavigate();
  const path = useLocation({ select: (location) => location.pathname.replace(/\/$/, "") });
  const base = courseBreadcrumb(course).href;

  return (
    <Stack className="course-page" gap="lg" key={course.id}>
      <Group justify="space-between">
        <Group wrap="nowrap" miw={0}>
          <Text size="30px">{course.emoji}</Text>
          <Title order={2} style={{ overflowWrap: "anywhere" }}>
            {course.name}
          </Title>
        </Group>
        {course.status === "draft" && <Draft />}
      </Group>
      <Tabs
        value={path}
        onChange={(to) => {
          if (to) {
            void navigate({ to });
          }
        }}
      >
        <Tabs.List>
          <Tabs.Tab value={base} leftSection={<BookOpenIcon size={17} />}>
            О курсе
          </Tabs.Tab>
          {getCourseManagementSections(course).map(({ href, label, TabIcon }) => (
            <Tabs.Tab key={href} value={href} leftSection={<TabIcon size={17} />}>
              {label}
            </Tabs.Tab>
          ))}
        </Tabs.List>
      </Tabs>
      <Outlet />
    </Stack>
  );
}
