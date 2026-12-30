import "./register-src.ts";

const { seedDatabase } = await import("@/app/seed.server.ts");

await seedDatabase();
