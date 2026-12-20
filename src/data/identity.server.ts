import { bigint } from "drizzle-orm/pg-core";

export function identity() {
  return bigint({ mode: "bigint" }).primaryKey().generatedAlwaysAsIdentity();
}
