import { createFileRoute } from "@tanstack/react-router";
import { checkDatabaseReadiness } from "../../app/readiness.server.ts";

export const Route = createFileRoute("/health/ready")({
  server: {
    handlers: {
      GET: async () => {
        try {
          await checkDatabaseReadiness();

          return Response.json({ status: "ready" });
        } catch {
          return Response.json({ status: "unavailable" }, { status: 503 });
        }
      },
    },
  },
});
