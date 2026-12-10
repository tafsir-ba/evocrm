import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/audit/create-audit-log", () => ({
  createAuditLog: vi.fn(),
}));

vi.mock("@/server/permissions/owner-protection", () => ({
  assertOwnerProtection: vi.fn(),
  assertRoleBelongsToWorkspace: vi.fn(),
}));

vi.mock("@/server/repositories/reassignment", () => ({
  countAssignedRecords: vi.fn(),
  hasAssignedRecords: vi.fn(),
}));

vi.mock("@/server/repositories/memberships", () => ({
  createMembership: vi.fn(),
  findMembership: vi.fn(),
  findMembershipByIdInWorkspace: vi.fn(),
  findMembershipsForWorkspace: vi.fn(),
  reactivateMembership: vi.fn(),
  updateMembership: vi.fn(),
}));

vi.mock("@/server/repositories/roles", () => ({
  findRoleByIdInWorkspace: vi.fn(),
}));

vi.mock("@/server/repositories/users", () => ({
  findUserByEmail: vi.fn(),
  findUserById: vi.fn(),
}));

import { updateMembershipInWorkspace } from "@/server/services/memberships";
import {
  findMembershipByIdInWorkspace,
  updateMembership,
} from "@/server/repositories/memberships";
import { countAssignedRecords, hasAssignedRecords } from "@/server/repositories/reassignment";

describe("memberships service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("blocks any active to non-active transition when assigned records exist", async () => {
    vi.mocked(findMembershipByIdInWorkspace).mockResolvedValue({
      id: "m-active",
      userId: "user-2",
      workspaceId: "ws-1",
      roleId: "role-agent",
      status: "active",
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    vi.mocked(countAssignedRecords).mockResolvedValue({
      leads: 2,
      properties: 0,
      opportunities: 0,
      activities: 0,
      projects: 0,
    });
    vi.mocked(hasAssignedRecords).mockReturnValue(true);

    await expect(
      updateMembershipInWorkspace({
        workspaceId: "ws-1",
        membershipId: "m-active",
        actorId: "user-1",
        data: { status: "suspended" },
      }),
    ).rejects.toMatchObject({
      code: "CONFLICT",
    });

    expect(updateMembership).not.toHaveBeenCalled();
  });
});
