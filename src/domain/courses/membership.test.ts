import { describe, expect, expectTypeOf, it } from "vitest";
import { canPerform, membershipTransition } from "./membership.shared.ts";

const actors = ["owner", "teacher", "student", null] as const;

describe.each([
  [{ type: "findByEmail" }, ["owner"]],
  [{ type: "appointTeacher" }, ["owner"]],
  [{ type: "demoteTeacher" }, ["owner"]],
  [{ type: "remove", targetRole: "student" }, ["owner", "teacher"]],
  [{ type: "remove", targetRole: "teacher" }, ["owner"]],
  [{ type: "remove", targetRole: "owner" }, []],
  [{ type: "ban", targetRole: "student" }, ["owner", "teacher"]],
  [{ type: "ban", targetRole: "teacher" }, ["owner"]],
  [{ type: "ban", targetRole: "owner" }, []],
  [{ type: "listBans" }, ["owner"]],
  [{ type: "updateBanReason" }, ["owner"]],
  [{ type: "unban" }, ["owner"]],
  [{ type: "leave" }, ["teacher", "student"]],
] as const)("canPerform · %j", (operation, allowed) => {
  it.each(actors)("роль инициатора — %s", (role) => {
    const expected = allowed.some((candidate) => candidate === role);

    expect(canPerform(role, operation)).toBe(expected);
  });
});

const states = ["none", "student", "teacher", "owner", "banned"] as const;

type State = (typeof states)[number];
type Event = Parameters<typeof membershipTransition>[1];
type MembershipChange = NonNullable<ReturnType<typeof membershipTransition>>;

type TransitionCase = {
  event: Event;
  expectedByInitialState: Partial<Record<State, MembershipChange>>;
};

const transitions: TransitionCase[] = [
  {
    event: { type: "appointTeacher" },
    expectedByInitialState: {
      none: { action: "createMembership", role: "teacher" },
      student: { action: "changeMembershipRole", role: "teacher" },
    },
  },
  {
    event: { type: "demoteTeacher", groupId: 101n },
    expectedByInitialState: {
      teacher: { action: "changeMembershipRole", role: "student", groupId: 101n },
    },
  },
  {
    event: { type: "joinByInvite", groupId: 202n },
    expectedByInitialState: {
      none: { action: "createMembership", role: "student", groupId: 202n },
    },
  },
  {
    event: { type: "leave" },
    expectedByInitialState: {
      student: { action: "removeMembership" },
      teacher: { action: "removeMembership" },
    },
  },
  {
    event: { type: "remove" },
    expectedByInitialState: {
      student: { action: "removeMembership" },
      teacher: { action: "removeMembership" },
    },
  },
  {
    event: { type: "ban" },
    expectedByInitialState: { student: { action: "banUser" }, teacher: { action: "banUser" } },
  },
  {
    event: { type: "unban" },
    expectedByInitialState: { banned: { action: "unbanUser" } },
  },
];

describe.each(transitions)(
  "membershipTransition · $event.type",
  ({ event, expectedByInitialState }) => {
    it.each(states)("исходное состояние — %s", (state) => {
      expect(membershipTransition(state, event)).toStrictEqual(
        expectedByInitialState[state] ?? null,
      );
    });
  },
);

describe("типы переходов участия", () => {
  it("понижение и вступление требуют целевую подгруппу", () => {
    expectTypeOf<{ type: "demoteTeacher" }>().not.toExtend<Event>();
    expectTypeOf<{ type: "joinByInvite" }>().not.toExtend<Event>();
  });

  it("отсутствие участия и блокировка допустимы только как исходные состояния", () => {
    expectTypeOf<"none" | "banned">().toExtend<Parameters<typeof membershipTransition>[0]>();
    expectTypeOf<Extract<MembershipChange, { role: string }>["role"]>().toEqualTypeOf<
      "teacher" | "student"
    >();
  });
});
