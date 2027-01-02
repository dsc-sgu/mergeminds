import type { JoinParticipation, Participation } from "./course.shared.ts";

type Role = Participation["role"];

const permissions = {
  findByEmail: ["owner"],
  appointTeacher: ["owner"],
  demoteTeacher: ["owner"],
  listBans: ["owner"],
  updateBanReason: ["owner"],
  unban: ["owner"],
  leave: ["teacher", "student"],
} satisfies Record<string, Role[]>;

const removalAndBanPermissions: Record<Role, readonly Role[]> = {
  owner: [],
  teacher: ["owner"],
  student: ["owner", "teacher"],
};

type Operation = { type: keyof typeof permissions } | { type: "remove" | "ban"; targetRole: Role };

export function canPerform(role: Role | null, operation: Operation): boolean {
  const allowed =
    operation.type === "remove" || operation.type === "ban"
      ? removalAndBanPermissions[operation.targetRole]
      : permissions[operation.type];

  return allowed.some((allowedRole) => allowedRole === role);
}

type MembershipState = Role | "none" | "banned";
type MembershipEvent =
  | { type: "appointTeacher" | "leave" | "remove" | "ban" | "unban" }
  | { type: "demoteTeacher" | "joinByInvite"; groupId: bigint };

type MembershipChange =
  | ({ action: "createMembership" | "changeMembershipRole" } & JoinParticipation)
  | { action: "removeMembership" | "banUser" | "unbanUser" };

type Transitions = Partial<Record<MembershipEvent["type"], MembershipChange["action"]>>;

const endMembership = {
  leave: "removeMembership",
  remove: "removeMembership",
  ban: "banUser",
} satisfies Transitions;

const transitions: Record<MembershipState, Transitions> = {
  none: { appointTeacher: "createMembership", joinByInvite: "createMembership" },
  owner: {},
  teacher: { ...endMembership, demoteTeacher: "changeMembershipRole" },
  student: { ...endMembership, appointTeacher: "changeMembershipRole" },
  banned: { unban: "unbanUser" },
};

export function membershipTransition(
  state: MembershipState,
  event: MembershipEvent,
): MembershipChange | null {
  const action = transitions[state][event.type];

  if (!action) {
    return null;
  }

  if (action === "createMembership" || action === "changeMembershipRole") {
    return event.type === "demoteTeacher" || event.type === "joinByInvite"
      ? { action, role: "student", groupId: event.groupId }
      : { action, role: "teacher" };
  }

  return { action };
}
