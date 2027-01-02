import { createFileRoute, notFound } from "@tanstack/react-router";
import { z } from "zod";
import { NavigationComposition, Sidebar, routeNavigation } from "@/modules/navigation/public.ui.ts";
import { RosterPrototype } from "@/ui/courses/roster/prototype.ui.tsx";
import "@/ui/courses/courses.css";

const course = {
  label: "Алгоритмы и структуры данных",
  href: "/prototype/roster",
  emoji: "📚",
  id: "110",
};

export const Route = createFileRoute("/prototype/roster")({
  beforeLoad: () => {
    if (!import.meta.env.DEV) {
      throw notFound();
    }
  },
  validateSearch: z.object({ variant: z.enum(["A", "B", "C"]).optional() }),
  loader: () => course,
  component: Page,
});

function Page() {
  const { variant = "A" } = Route.useSearch();
  const navigate = Route.useNavigate();

  return (
    <NavigationComposition
      routes={[routeNavigation(Route, { breadcrumbs: () => [course], courseId: () => course.id })]}
      renderSidebar={(props) => (
        <Sidebar {...props} courses={[course]} renderCourseBranch={(_, heading) => heading} />
      )}
    >
      <RosterPrototype
        title={course.emoji + " " + course.label}
        variant={variant}
        change={(next) =>
          void navigate({ search: { variant: next }, replace: true, resetScroll: false })
        }
      />
    </NavigationComposition>
  );
}
