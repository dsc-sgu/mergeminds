import { Route as CourseRoute } from "./_authenticated.courses.$courseId.{-$section}.tsx";
import { Route as NewRoute } from "./_authenticated.courses.new.tsx";
import { rpc, courseBreadcrumb, sections, details } from "../presentation/courses/client.ui.ts";
import { NoticesProvider } from "../presentation/courses/common.ui.tsx";
import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { ORPCError } from "@orpc/client";
import { useSuspenseQuery, useMutation } from "@tanstack/react-query";
import {
  NavigationComposition,
  routeNavigation,
  Sidebar,
  CourseBranch,
} from "../modules/navigation/public.ui.ts";
import { authRpc } from "../presentation/auth/client.ui.ts";

export const Route = createFileRoute("/_authenticated")({
  beforeLoad: async ({ context }) => {
    try {
      await context.queryClient.query({ ...authRpc.me.queryOptions(), retry: false });
    } catch (error) {
      if (error instanceof ORPCError && error.code === "UNAUTHORIZED") {
        throw redirect({ to: "/login" });
      }

      throw error;
    }
  },
  loader: ({ context }) => context.queryClient.query(rpc.list.queryOptions()),
  component: AuthenticatedLayout,
});

const navigationRoutes = [
  routeNavigation(Route, { breadcrumbs: () => [{ label: "Мои курсы", href: "/" }] }),
  routeNavigation(NewRoute, {
    breadcrumbs: () => [{ label: "Создание курса", href: "/courses/new" }],
  }),
  routeNavigation(CourseRoute, {
    breadcrumbs: (c) => [courseBreadcrumb(c)],
    courseId: (c) => String(c.id),
    query: (c) => ({ ...details(c.id), staleTime: 30000 }),
  }),
];

function AuthenticatedLayout() {
  const { data: user } = useSuspenseQuery(authRpc.me.queryOptions());
  const { data: courses } = useSuspenseQuery(rpc.list.queryOptions());
  const logout = useMutation({
    throwOnError: true,
    mutationFn: () => authRpc.logout.call(undefined),
    onSuccess: () => {
      window.location.href = "/login";
    },
  });

  return (
    <NavigationComposition
      routes={navigationRoutes}
      renderSidebar={(sidebarProps) => (
        <Sidebar
          {...sidebarProps}
          courses={courses.map((c) => ({
            ...courseBreadcrumb(c),
            emoji: c.emoji,
            id: String(c.id),
          }))}
          renderCourseBranch={(course, heading) => {
            const current = courses.find((c) => String(c.id) === course.id);

            return (
              <CourseBranch
                course={course}
                heading={heading}
                path={sidebarProps.path}
                state={{
                  status: "ready",
                  tasks: [],
                  sections: current ? sections(current) : [],
                  refreshing: false,
                }}
              />
            );
          }}
          user={{
            name: user.fullName,
            busy: logout.isPending,
            onLogout: () => logout.mutate(),
          }}
        />
      )}
    >
      <NoticesProvider>
        <Outlet />
      </NoticesProvider>
    </NavigationComposition>
  );
}
