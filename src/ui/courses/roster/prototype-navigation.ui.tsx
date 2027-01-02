import { useMediaQuery } from "@mantine/hooks";
import type { ReactNode } from "react";
import { AppLayout, CourseBranch, Sidebar } from "@/modules/navigation/public.ui.ts";
import { Anchor, Stack, Title } from "@mantine/core";
import { Link } from "@tanstack/react-router";

const home = { href: "/prototype/roster/courses", label: "Мои курсы" };

export const initialCourse = {
  name: "Алгоритмы и структуры данных",
  description: "В курсе разберём алгоритмы поиска и сортировки, деревья и графы.",
  status: "open",
  version: 1,
  emoji: "📚",
  id: 110n,
} as const;
const links = {
  courses: home,
  course: { href: "/prototype/roster/course", label: "О курсе" },
  settings: { href: "/prototype/roster/settings", label: "Настройки", icon: "settings" },
  students: { href: "/prototype/roster/students", label: "Студенты", icon: "members" },
  teachers: { href: "/prototype/roster/teachers", label: "Преподаватели", icon: "teachers" },
  blocks: { href: "/prototype/roster/blocks", label: "Блокировки", icon: "blocks" },
} as const;

type Section = keyof typeof links;
export type Navigation = { section: Section; go: (next: Section) => void };

export function PrototypeNavigation({
  section,
  name,
  emoji,
  owner,
  manager,
  active,
  children,
}: Pick<Navigation, "section"> & {
  name: string;
  emoji: string;
  owner: boolean;
  manager: boolean;
  active: boolean;
  children: ReactNode;
}) {
  const course = { ...links.course, label: name, emoji, id: "110" };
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
    ? [links.students, links.teachers, ...(owner ? [links.blocks] : []), links.settings]
    : [links.settings];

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
          <Title order={2} style={{ overflowWrap: "anywhere" }}>
            {course.emoji} {course.label}
          </Title>
        )}
        {children}
      </Stack>
    </AppLayout>
  );
}
