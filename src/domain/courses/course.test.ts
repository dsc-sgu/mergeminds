import { describe, expect, expectTypeOf, it } from "vitest";
import { normalizeGroupName, type JoinParticipation, type Participation } from "./course.shared.ts";

describe("нормализация названия подгруппы", () => {
  it.each([
    ["Подгруппа 1", "подгруппа 1"],
    ["  ПОДГРУППА 2  ", "подгруппа 2"],
    ["  ПрОеКт 1 ", "проект 1"],
    ["\tGroup A\n", "group a"],
    ["  Подгруппа   3 ", "подгруппа 3"],
    ["Подгруппа\t\n\u00a04", "подгруппа 4"],
  ])("приводит %j к ключу %j", (input, expected) => {
    expect(normalizeGroupName(input)).toBe(expected);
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
