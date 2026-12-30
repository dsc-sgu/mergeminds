import { createRouter } from "@tanstack/react-router";
import { createQueryClient } from "@/modules/query-client/public.ui.ts";
import { routeTree } from "./routeTree.gen";

export function getRouter() {
  const queryClient = createQueryClient();
  const router = createRouter({
    routeTree,
    context: { queryClient },
    defaultPreload: "intent",
    defaultPreloadStaleTime: 0,
  });

  return router;
}

declare module "@tanstack/react-router" {
  // oxlint-disable-next-line typescript/consistent-type-definitions -- module augmentation: слияние с типами TanStack Router
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
