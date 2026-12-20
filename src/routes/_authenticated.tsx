import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { ORPCError } from "@orpc/client";
import { useSuspenseQuery, useMutation } from "@tanstack/react-query";
import {
  NavigationComposition,
  routeNavigation,
  Sidebar,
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
  component: AuthenticatedLayout,
});

const navigationRoutes = [
  routeNavigation(Route, { breadcrumbs: () => [{ label: "Мои курсы", href: "/" }] }),
];

function AuthenticatedLayout() {
  const { data: user } = useSuspenseQuery(authRpc.me.queryOptions());
  const logout = useMutation({
    throwOnError: true,
    mutationFn: (scope: "current" | "all") =>
      scope === "all" ? authRpc.logoutAll.call(undefined) : authRpc.logout.call(undefined),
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
          courses={[]}
          renderCourseBranch={() => null}
          user={{
            name: user.fullName,
            busy: logout.isPending,
            onLogout: () => logout.mutate("current"),
            onLogoutAll: () => logout.mutate("all"),
          }}
        />
      )}
    >
      <Outlet />
    </NavigationComposition>
  );
}
