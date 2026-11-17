/**
 * Team rules: who may change settings and members, and the safeguards
 * that stop a business locking itself out.
 *
 * Pure functions with no database or React, so they're easy to test and
 * the SAME rules can run in pages (to hide buttons) and in Server Actions
 * (to actually refuse the change). Hiding a button is only a courtesy;
 * the action check is what protects the data.
 */
import type { Member, MemberRole } from "@/types/domain";

export const ROLE_LABELS: Record<MemberRole, string> = {
  owner: "Owner",
  admin: "Admin",
  member: "Member",
};

export const ROLE_DESCRIPTIONS: Record<MemberRole, string> = {
  owner: "Full access, including making other people owners.",
  admin: "Can change business settings and manage members (except owners).",
  member: "Can log time and manage clients and jobs.",
};

/** Owners and admins can change business settings and the team. */
export function canManage(member: Pick<Member, "role" | "active">): boolean {
  return member.active && (member.role === "owner" || member.role === "admin");
}

/** Whether to offer the edit page for a member. Admins can't edit owners. */
export function canEditMember(
  actor: Pick<Member, "role" | "active">,
  target: Pick<Member, "role">,
): boolean {
  return (
    canManage(actor) && (actor.role === "owner" || target.role !== "owner")
  );
}

/** The roles this person is allowed to give someone. Only owners can create owners. */
export function assignableRoles(actor: Pick<Member, "role">): MemberRole[] {
  return actor.role === "owner"
    ? ["owner", "admin", "member"]
    : ["admin", "member"];
}

export interface MemberChange {
  /** The person making the change. */
  actor: Member;
  /** The member being changed, or null when adding someone new. */
  target: Member | null;
  /** The role and active state they'll have afterwards. */
  next: { role: MemberRole; active: boolean };
  /** Everyone currently in the organisation (for the last-owner check). */
  members: readonly Member[];
}

/**
 * Checks whether a member change is allowed.
 * Returns null if it is, or a message explaining why not.
 */
export function checkMemberChange({
  actor,
  target,
  next,
  members,
}: MemberChange): string | null {
  if (!canManage(actor)) {
    return "Only owners and admins can manage the team.";
  }

  // Admins can't touch owners, or create new ones. Otherwise an admin
  // could promote themselves and remove the real owner.
  if (actor.role !== "owner") {
    if (target?.role === "owner") return "Only an owner can change an owner.";
    if (next.role === "owner")
      return "Only an owner can make someone an owner.";
  }

  if (target && target.id === actor.id && !next.active) {
    return "You can't deactivate yourself.";
  }

  // Someone must always be able to manage the business.
  const losesOwner =
    target?.role === "owner" &&
    target.active &&
    (next.role !== "owner" || !next.active);
  if (losesOwner) {
    const otherOwners = members.filter(
      (m) => m.id !== target.id && m.role === "owner" && m.active,
    );
    if (otherOwners.length === 0) {
      return "The business needs at least one active owner. Make someone else an owner first.";
    }
  }

  return null;
}

/** Emails are unique within an organisation (they'll be the login in Stage 9). */
export function isEmailTaken(
  members: readonly Member[],
  email: string,
  exceptId?: string,
): boolean {
  const wanted = email.trim().toLowerCase();
  return members.some(
    (m) => m.id !== exceptId && m.email.toLowerCase() === wanted,
  );
}

const ROLE_ORDER: Record<MemberRole, number> = {
  owner: 0,
  admin: 1,
  member: 2,
};

/** Active people first, then by role (owners first), then by name. */
export function sortMembers<T extends Member>(members: readonly T[]): T[] {
  return [...members].sort(
    (a, b) =>
      Number(b.active) - Number(a.active) ||
      ROLE_ORDER[a.role] - ROLE_ORDER[b.role] ||
      a.name.localeCompare(b.name),
  );
}
