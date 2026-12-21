import { describe, expect, it } from "vitest";
import {
  addGroupInput,
  deleteCourseInput,
  saveSettingsInput,
  setStatusInput,
} from "./schemas.shared.ts";

const settings = { name: "Курс", description: "Описание", emoji: "📚" };

describe.each([
  { operation: "saveSettings", schema: saveSettingsInput, input: { courseId: 1n, settings } },
  { operation: "setStatus", schema: setStatusInput, input: { courseId: 1n, status: "open" } },
  { operation: "deleteCourse", schema: deleteCourseInput, input: { courseId: 1n, name: "Курс" } },
])("$operation проверяет версию курса", ({ schema, input }) => {
  it.each([1, 2_147_483_647])("принимает expectedVersion = %i", (expectedVersion) => {
    expect(schema.safeParse({ ...input, expectedVersion }).success).toBe(true);
  });

  it.each([-1, 0, 1.5, 2_147_483_648])("отклоняет expectedVersion = %s", (expectedVersion) => {
    expect(schema.safeParse({ ...input, expectedVersion }).success).toBe(false);
  });

  it("требует expectedVersion", () => {
    expect(schema.safeParse(input).success).toBe(false);
  });

  it("не принимает version вместо expectedVersion", () => {
    expect(schema.safeParse({ ...input, version: 1 }).success).toBe(false);
  });
});

it("addGroup не требует версии курса", () => {
  expect(addGroupInput.safeParse({ courseId: 1n }).success).toBe(true);
});
