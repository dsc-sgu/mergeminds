import { describe, expect, expectTypeOf, it } from "vitest";
import {
  change,
  normalizeGroupName,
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
  it("требует положительную целую версию в пределах int4 для save, state и delete", () => {
    expect(change.safeParse({ action: "state", status: "open", version: 1 }).success).toBe(true);
    expect(change.safeParse({ action: "delete", name: "Курс", version: 2147483647 }).success).toBe(
      true,
    );
    expect(change.safeParse({ action: "addGroup" }).success).toBe(true);

    expect(change.safeParse({ action: "state", status: "open" }).success).toBe(false);
    expect(change.safeParse({ action: "state", status: "open", version: 0 }).success).toBe(false);
    expect(change.safeParse({ action: "state", status: "open", version: 2147483648 }).success).toBe(
      false,
    );
    expect(change.safeParse({ action: "delete", name: "Курс" }).success).toBe(false);
    expect(change.safeParse({ action: "delete", name: "Курс", version: 1.5 }).success).toBe(false);
  });
});
