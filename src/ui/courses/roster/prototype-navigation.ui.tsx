import { useMediaQuery } from "@mantine/hooks";
import type { ReactNode } from "react";
import { AppLayout, CourseBranch, Sidebar } from "@/modules/navigation/public.ui.ts";
import { Anchor, Stack, Title, Text, Button } from "@mantine/core";
import { Link } from "@tanstack/react-router";

const home = { href: "/prototype/roster/courses", label: "Мои курсы" };
const course = {
  href: "/prototype/roster/course",
  label: "Алгоритмы и структуры данных",
  emoji: "📚",
  id: "110",
};
const links = {
  courses: home,
  course,
  students: { href: "/prototype/roster/students", label: "Студенты", icon: "members" },
  teachers: { href: "/prototype/roster/teachers", label: "Преподаватели", icon: "teachers" },
  blocks: { href: "/prototype/roster/blocks", label: "Блокировки", icon: "blocks" },
} as const;

type Section = keyof typeof links;
export type Navigation = { section: Section; go: (next: Section) => void };

export function PrototypeNavigation({
  section,
  go,
  owner,
  manager,
  active,
  children,
}: Navigation & { owner: boolean; manager: boolean; active: boolean; children: ReactNode }) {
  const current = links[section];
  const atHome = section === "courses";
  const compact = useMediaQuery("(max-width: 520px)");
  const parent = compact && section !== "course" ? { ...course, label: "Курс" } : course;
  const breadcrumbs = [
    home,
    ...(atHome ? [] : [parent]),
    ...(atHome || section === "course" ? [] : [current]),
  ];
  const sections = manager
    ? [links.students, links.teachers, ...(owner ? [links.blocks] : [])]
    : [];

  return (
    <AppLayout
      homeHref={home.href}
      path={current.href}
      breadcrumbs={breadcrumbs}
      renderSidebar={({ drawer }) => (
        <Sidebar
          path={current.href}
          homeHref={home.href}
          drawer={drawer}
          currentCourseId={atHome ? undefined : course.id}
          courses={active ? [course] : []}
          renderCourseBranch={(entry, heading) => (
            <CourseBranch
              course={entry}
              heading={heading}
              path={current.href}
              state={{ status: "ready", refreshing: false, tasks: [], sections }}
            />
          )}
        />
      )}
    >
      <Stack className="course-page prototype-roster" pb={90} gap="lg">
        {atHome ? (
          <>
            <Title order={2}>Мои курсы</Title>
            {active && (
              <Anchor component={Link} to={course.href} className="course-row">
                {course.emoji} {course.label}
              </Anchor>
            )}
          </>
        ) : (
          <Title order={2}>
            {course.emoji} {course.label}
          </Title>
        )}
        {active && section === "course" && (
          <Stack align="start">
            <Title order={3}>Все задания</Title>
            <Text c="dimmed">Заданий пока нет</Text>
            {manager && (
              <Button variant="default" onClick={() => go("students")}>
                Студенты
              </Button>
            )}
          </Stack>
        )}
        {children}
      </Stack>
    </AppLayout>
  );
}
