import { describe, expect, it } from "vitest";
import type {
  Member,
  MemberId,
  MemberRole,
  OrganisationId,
} from "@/types/domain";
import {
  assignableRoles,
  canEditMember,
  canManage,
  checkMemberChange,
  isEmailTaken,
  sortMembers,
} from "./team";

function member(id: string, role: MemberRole, active = true): Member {
  return {
    id: id as MemberId,
    organisationId: "org" as OrganisationId,
    name: id,
    email: `${id}@example.com`,
    role,
    active,
    createdAt: "2026-01-01T00:00:00Z",
  };
}

const owner = member("owner", "owner");
const admin = member("admin", "admin");
const staff = member("staff", "member");
const team = [owner, admin, staff];

describe("canManage", () => {
  it("allows active owners and admins only", () => {
    expect(canManage(owner)).toBe(true);
    expect(canManage(admin)).toBe(true);
    expect(canManage(staff)).toBe(false);
    expect(canManage(member("x", "owner", false))).toBe(false);
  });
});

describe("assignableRoles", () => {
  it("only lets owners create owners", () => {
    expect(assignableRoles(owner)).toContain("owner");
    expect(assignableRoles(admin)).not.toContain("owner");
  });
});

describe("checkMemberChange", () => {
  const ok = { role: "member" as const, active: true };

  it("refuses members", () => {
    expect(
      checkMemberChange({
        actor: staff,
        target: null,
        next: ok,
        members: team,
      }),
    ).toMatch(/Only owners and admins/);
  });

  it("lets admins add and edit non-owners", () => {
    expect(
      checkMemberChange({
        actor: admin,
        target: null,
        next: ok,
        members: team,
      }),
    ).toBeNull();
    expect(
      checkMemberChange({
        actor: admin,
        target: staff,
        next: { role: "admin", active: true },
        members: team,
      }),
    ).toBeNull();
  });

  it("stops admins changing owners or creating them", () => {
    expect(
      checkMemberChange({
        actor: admin,
        target: owner,
        next: { role: "owner", active: true },
        members: team,
      }),
    ).toMatch(/Only an owner can change an owner/);
    expect(
      checkMemberChange({
        actor: admin,
        target: admin,
        next: { role: "owner", active: true },
        members: team,
      }),
    ).toMatch(/Only an owner can make/);
  });

  it("stops people deactivating themselves", () => {
    expect(
      checkMemberChange({
        actor: admin,
        target: admin,
        next: { role: "admin", active: false },
        members: team,
      }),
    ).toMatch(/can't deactivate yourself/);
  });

  it("keeps at least one active owner", () => {
    expect(
      checkMemberChange({
        actor: owner,
        target: owner,
        next: { role: "admin", active: true },
        members: team,
      }),
    ).toMatch(/at least one active owner/);
  });

  it("allows demoting an owner when another active owner exists", () => {
    const second = member("second", "owner");
    expect(
      checkMemberChange({
        actor: owner,
        target: second,
        next: { role: "member", active: false },
        members: [...team, second],
      }),
    ).toBeNull();
  });

  it("doesn't count an inactive owner as a backup", () => {
    const gone = member("gone", "owner", false);
    expect(
      checkMemberChange({
        actor: owner,
        target: owner,
        next: { role: "member", active: true },
        members: [...team, gone],
      }),
    ).toMatch(/at least one active owner/);
  });
});

describe("isEmailTaken", () => {
  it("ignores case and the member being edited", () => {
    expect(isEmailTaken(team, " ADMIN@example.com ")).toBe(true);
    expect(isEmailTaken(team, "admin@example.com", "admin")).toBe(false);
    expect(isEmailTaken(team, "new@example.com")).toBe(false);
  });
});

describe("sortMembers", () => {
  it("puts active first, then owners, admins, members", () => {
    const gone = member("aaa", "owner", false);
    expect(sortMembers([staff, gone, admin, owner]).map((m) => m.id)).toEqual([
      "owner",
      "admin",
      "staff",
      "aaa",
    ]);
  });
});

describe("canEditMember", () => {
  it("lets owners edit anyone and admins edit non-owners", () => {
    expect(canEditMember(owner, owner)).toBe(true);
    expect(canEditMember(admin, staff)).toBe(true);
    expect(canEditMember(admin, owner)).toBe(false);
    expect(canEditMember(staff, staff)).toBe(false);
  });
});
