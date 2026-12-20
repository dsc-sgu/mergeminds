import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "postgresql",
  schema: ["./src/data/**/schema.server.ts"],
  out: "./migrations",
});
