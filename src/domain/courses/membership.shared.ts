import type { JoinParticipation, Participation } from "./course.shared.ts";

type Role = Participation["role"];
type ActorRole = Role;
type TargetRole = Role;

const allowedActorsByOperation = {
  findByEmail: ["owner"],
  appointTeacher: ["owner"],
  demoteTeacher: ["owner"],
  listBans: ["owner"],
  updateBanReason: ["owner"],
  unban: ["owner"],
  leave: ["teacher", "student"],
} satisfies Record<string, readonly ActorRole[]>;

const removalAndBanPermissions: Record<TargetRole, readonly ActorRole[]> = {
  owner: [],
  teacher: ["owner"],
  student: ["owner", "teacher"],
};

type Operation =
  | { type: keyof typeof allowedActorsByOperation }
  | { type: "remove" | "ban"; targetRole: TargetRole };

export function canPerform(actorRole: ActorRole | null, operation: Operation): boolean {
  const allowedActors =
    operation.type === "remove" || operation.type === "ban"
      ? removalAndBanPermissions[operation.targetRole]
      : allowedActorsByOperation[operation.type];

  return allowedActors.some((role) => role === actorRole);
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
    if (event.type === "demoteTeacher" || event.type === "joinByInvite") {
      return { action, role: "student", groupId: event.groupId };
    } else {
      return { action, role: "teacher" };
    }
  }

  return { action };
}
