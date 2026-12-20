import { describe, expect, it } from "vitest";
import {
  addGroupInput,
  deleteCourseInput,
  saveSettingsInput,
  setStatusInput,
} from "./schemas.shared.ts";

describe("валидация версии в операциях изменения курса", () => {
  it("требует положительную целую версию в пределах int4 для saveSettings, setStatus и deleteCourse", () => {
    const validSettings = { name: "Курс", description: "Описание", emoji: "📚" } as const;

    expect(
      saveSettingsInput.safeParse({ courseId: 1n, settings: validSettings, expectedVersion: 1 })
        .success,
    ).toBe(true);
    expect(
      setStatusInput.safeParse({ courseId: 1n, status: "open", expectedVersion: 1 }).success,
    ).toBe(true);
    expect(
      deleteCourseInput.safeParse({ courseId: 1n, name: "Курс", expectedVersion: 2147483647 })
        .success,
    ).toBe(true);
    expect(addGroupInput.safeParse({ courseId: 1n }).success).toBe(true);

    expect(setStatusInput.safeParse({ courseId: 1n, status: "open", version: 1 }).success).toBe(
      false,
    );
    expect(setStatusInput.safeParse({ courseId: 1n, status: "open" }).success).toBe(false);
    expect(
      setStatusInput.safeParse({ courseId: 1n, status: "open", expectedVersion: 0 }).success,
    ).toBe(false);
    expect(
      setStatusInput.safeParse({ courseId: 1n, status: "open", expectedVersion: 2147483648 })
        .success,
    ).toBe(false);
    expect(deleteCourseInput.safeParse({ courseId: 1n, name: "Курс" }).success).toBe(false);
    expect(
      deleteCourseInput.safeParse({ courseId: 1n, name: "Курс", expectedVersion: 1.5 }).success,
    ).toBe(false);
  });
});
