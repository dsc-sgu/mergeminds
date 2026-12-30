import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "unit",
          include: ["devtools/**/*.test.ts", "src/**/*.test.ts", "tests/helpers/**/*.test.ts"],
        },
      },
      {
        test: {
          name: "integration",
          include: ["tests/integration/**/*.test.ts"],
          globalSetup: ["./tests/helpers/setup.ts"],
        },
      },
    ],
  },
});
