import { describe, expect, expectTypeOf, it } from "vitest";
import {
  addGroupInput,
  deleteCourseInput,
  normalizeGroupName,
  saveSettingsInput,
  setStatusInput,
  type JoinParticipation,
  type Participation,
} from "./course.shared.ts";

describe("нормализация названия подгруппы", () => {
  it.each([
    ["Подгруппа 1", "подгруппа 1"],
    ["  ПОДГРУППА 2  ", "подгруппа 2"],
    ["\tGroup A\n", "group a"],
    ["  Подгруппа   3 ", "подгруппа   3"],
  ])("приводит %j к ключу %j", (input, expected) => {
    expect(normalizeGroupName(input)).toBe(expected);
  });

  it("даёт одинаковый ключ для названий с разным регистром и крайними пробелами", () => {
    expect(normalizeGroupName("  ПрОеКт 1 ")).toBe(normalizeGroupName("проект 1"));
  });
});

describe("типы участия в курсе", () => {
  it("разделяют участие при вступлении и полное участие, допуская groupId только для студента", () => {
    expectTypeOf<JoinParticipation>().toExtend<Participation>();
    expectTypeOf<{ role: "owner" }>().toExtend<Participation>();
    expectTypeOf<{ role: "teacher" }>().toExtend<JoinParticipation>();
    expectTypeOf<{ role: "student"; groupId: bigint }>().toExtend<JoinParticipation>();

    expectTypeOf<{ role: "owner" }>().not.toExtend<JoinParticipation>();
    expectTypeOf<{ role: "owner"; groupId: bigint }>().not.toExtend<Participation>();
    expectTypeOf<{ role: "teacher"; groupId: bigint }>().not.toExtend<Participation>();
    expectTypeOf<{ role: "teacher"; groupId: bigint }>().not.toExtend<JoinParticipation>();
    expectTypeOf<{ role: "student" }>().not.toExtend<Participation>();
    expectTypeOf<{ role: "student" }>().not.toExtend<JoinParticipation>();
  });
});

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
