import { createFileRoute, notFound } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ORPCError } from "@orpc/client";
import { Alert, Group, Stack, Tabs, Title, Text } from "@mantine/core";
import { BookOpenIcon, ChalkboardTeacherIcon, GearSixIcon, UsersIcon } from "@phosphor-icons/react";
import { z } from "zod";
import { id } from "../domain/id.shared.ts";
import {
  details,
  rosterQuery,
  sections,
  courseBreadcrumb,
} from "../presentation/courses/client.ui.ts";
import { Draft } from "../presentation/courses/status.ui.tsx";
import { Markdown } from "../modules/markdown/public.ui.ts";
import { CourseSettings } from "../presentation/courses/settings.ui.tsx";
import { Members } from "../presentation/courses/members.ui.tsx";
import "../presentation/courses/courses.css";

export const Route = createFileRoute("/_authenticated/courses/$courseId/{-$section}")({
  validateSearch: z.object({
    groupId: z
      .union([z.int().positive(), z.string().regex(/^[1-9]\d{0,18}$/)])
      .optional()
      .catch(undefined),
  }),
  loader: async ({ params: { courseId, section }, context: { queryClient } }) => {
    if (
      !/^[1-9]\d{0,18}$/.test(courseId) ||
      !id.safeParse(BigInt(courseId)).success ||
      (section && !["students", "teachers", "settings"].includes(section))
    ) {
      throw notFound();
    }

    try {
      const course = await queryClient.query(details(BigInt(courseId)));

      if (section && course.role === "student") {
        throw new ORPCError("FORBIDDEN");
      }

      if (section === "students" || section === "teachers") {
        await queryClient.query(rosterQuery(BigInt(courseId)));
      }

      return course;
    } catch (error) {
      if (error instanceof ORPCError && error.code === "NOT_FOUND") {
        throw notFound();
      }

      throw error;
    }
  },
  errorComponent: ({ error }) => (
    <Alert color="red">
      {error instanceof ORPCError && error.code === "FORBIDDEN"
        ? "Нет доступа"
        : "Не удалось загрузить курс"}
    </Alert>
  ),
  component: Page,
});
function Page() {
  const { courseId, section } = Route.useParams();
  const navigate = Route.useNavigate();
  const { groupId } = Route.useSearch();

  const { data: course } = useSuspenseQuery(details(BigInt(courseId)));
  const base = courseBreadcrumb(course).href;
  const icons = [UsersIcon, ChalkboardTeacherIcon, GearSixIcon];

  function selectGroup(value: bigint | null) {
    if (value === null) {
      void navigate({ search: {}, resetScroll: false });

      return;
    }

    // Числа в query-параметрах TanStack Router читает как JSON. Сохраняем точность больших ID.
    const groupId = value > BigInt(Number.MAX_SAFE_INTEGER) ? String(value) : Number(value);

    void navigate({ search: { groupId }, resetScroll: false });
  }

  return (
    <Stack className="course-page" gap="lg" key={courseId}>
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
        value={section ?? "home"}
        onChange={(tab) => void navigate({ to: tab === "home" ? base : base + "/" + tab })}
      >
        <Tabs.List>
          <Tabs.Tab value="home" leftSection={<BookOpenIcon size={17} />}>
            О курсе
          </Tabs.Tab>
          {sections(course).map((link, i) => {
            const Icon = icons[i];

            return (
              <Tabs.Tab
                key={link.href}
                value={link.href.slice(base.length + 1)}
                leftSection={<Icon size={17} />}
              >
                {link.label}
              </Tabs.Tab>
            );
          })}
        </Tabs.List>
      </Tabs>
      {!("description" in course) && (
        <Alert color="gray" title="Курс готовится">
          Содержимое появится, когда преподаватель откроет курс.
        </Alert>
      )}
      {!section && "description" in course && <Markdown source={course.description} />}
      {course.role !== "student" && section === "settings" && <CourseSettings course={course} />}
      {course.role !== "student" && (section === "students" || section === "teachers") && (
        <Members
          course={course}
          section={section}
          groupId={groupId === undefined ? null : BigInt(groupId)}
          onGroupSelect={selectGroup}
        />
      )}
    </Stack>
  );
}
