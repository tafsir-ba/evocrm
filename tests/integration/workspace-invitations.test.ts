import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const sentEmails = vi.hoisted(() => [] as Array<{ to: string; text?: string }>);

vi.mock("@/server/email/resend", () => ({
  sendCampaignEmail: vi.fn(async (input: { to: string; text?: string }) => {
    sentEmails.push(input);
    return { success: true, messageId: `msg_${sentEmails.length}` };
  }),
}));

import { MembershipModel } from "@/models/membership";
import { RoleModel } from "@/models/role";
import { requireMembership } from "@/server/permissions/require-membership";
import { createMembership } from "@/server/repositories/memberships";
import { listWorkspaceMembersForWorkspace } from "@/server/services/members";
import {
  acceptWorkspaceInvitation,
  declineWorkspaceInvitation,
  inviteToWorkspace,
  listPendingWorkspaceInvitations,
  previewWorkspaceInvitation,
  revokeWorkspaceInvitation,
} from "@/server/services/workspace-invitations";
import {
  listActiveWorkspacesForUser,
  resolveFirstWorkspaceSlugForUser,
} from "@/server/services/workspaces";

import { createGoogleUser, createWorkspace } from "./helpers";

function lastTokenFor(email: string): string {
  const email_ = [...sentEmails].reverse().find((item) => item.to === email);
  const token = email_?.text?.match(/token=([a-f0-9]+)/)?.[1];
  if (!token) throw new Error(`No invitation email captured for ${email}`);
  return token;
}

async function agentRoleId(workspaceId: string): Promise<string> {
  const role = await RoleModel.findOne({ workspaceId, key: "agent" }).lean();
  if (!role) throw new Error("agent role missing");
  return role._id.toString();
}

describe("workspace membership requires an accepted invitation", () => {
  let evohomeOwner: { id: string; email: string };
  let newOwner: { id: string; email: string };
  let evohome: { id: string; slug: string };
  let agency: { id: string; slug: string };

  beforeAll(async () => {
    evohomeOwner = await createGoogleUser("owner@evo-home.test", "Evohome Owner");
    newOwner = await createGoogleUser("new.owner@example.test", "New Owner");
    evohome = await createWorkspace(evohomeOwner.id, "Evohome");
    agency = await createWorkspace(newOwner.id, "Aardvark Agency");
  });

  beforeEach(() => {
    sentEmails.length = 0;
  });

  it("does not add a registered user until they accept", async () => {
    await inviteToWorkspace({
      workspaceId: agency.id,
      actorId: newOwner.id,
      data: { email: "OWNER@evo-home.test", roleId: await agentRoleId(agency.id) },
    });

    expect(sentEmails).toHaveLength(1);
    expect(
      await MembershipModel.countDocuments({ userId: evohomeOwner.id, workspaceId: agency.id }),
    ).toBe(0);
    const workspaces = await listActiveWorkspacesForUser(evohomeOwner.id);
    expect(workspaces.map((workspace) => workspace.slug)).toEqual([evohome.slug]);
    // "Aardvark" sorts before "Evohome" but must not become his landing workspace.
    expect(await resolveFirstWorkspaceSlugForUser(evohomeOwner.id)).toBe(evohome.slug);
    const assignees = await listWorkspaceMembersForWorkspace(agency.id);
    expect(assignees.map((member) => member.userId)).toEqual([newOwner.id]);
    await expect(requireMembership(agency.id, evohomeOwner.id)).rejects.toBeTruthy();
  });

  it("answers the same way for registered and unregistered emails", async () => {
    const roleId = await agentRoleId(agency.id);
    const registered = await inviteToWorkspace({
      workspaceId: agency.id,
      actorId: newOwner.id,
      data: { email: "owner@evo-home.test", roleId },
    });
    const unregistered = await inviteToWorkspace({
      workspaceId: agency.id,
      actorId: newOwner.id,
      data: { email: "nobody@nowhere.test", roleId },
    });

    const shape = (item: typeof registered) => ({
      keys: Object.keys(item).sort(),
      roleName: item.roleName,
      invitedByName: item.invitedByName,
      expired: item.expired,
    });
    expect(shape(registered)).toEqual(shape(unregistered));
    expect(sentEmails.map((email) => email.to)).toEqual([
      "owner@evo-home.test",
      "nobody@nowhere.test",
    ]);
  });

  it("only the invited account can accept, and only with the emailed token", async () => {
    await inviteToWorkspace({
      workspaceId: agency.id,
      actorId: newOwner.id,
      data: { email: "owner@evo-home.test", roleId: await agentRoleId(agency.id) },
    });
    const token = lastTokenFor("owner@evo-home.test");

    await expect(
      acceptWorkspaceInvitation({ token, userId: newOwner.id, userEmail: newOwner.email }),
    ).rejects.toMatchObject({ code: "PERMISSION_DENIED" });
    await expect(
      acceptWorkspaceInvitation({
        token: "0".repeat(64),
        userId: evohomeOwner.id,
        userEmail: evohomeOwner.email,
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });

    await expect(
      previewWorkspaceInvitation({ token, userEmail: evohomeOwner.email }),
    ).resolves.toMatchObject({ workspaceName: "Aardvark Agency", roleName: "Agent" });

    await declineWorkspaceInvitation({
      token,
      userId: evohomeOwner.id,
      userEmail: evohomeOwner.email,
    });
    await expect(
      acceptWorkspaceInvitation({ token, userId: evohomeOwner.id, userEmail: evohomeOwner.email }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    expect(
      await MembershipModel.countDocuments({ userId: evohomeOwner.id, workspaceId: agency.id }),
    ).toBe(0);
  });

  it("a revoked invitation cannot be accepted", async () => {
    const invitation = await inviteToWorkspace({
      workspaceId: agency.id,
      actorId: newOwner.id,
      data: { email: "owner@evo-home.test", roleId: await agentRoleId(agency.id) },
    });
    const token = lastTokenFor("owner@evo-home.test");

    await revokeWorkspaceInvitation({
      workspaceId: agency.id,
      invitationId: invitation.id,
      actorId: newOwner.id,
    });

    await expect(
      acceptWorkspaceInvitation({ token, userId: evohomeOwner.id, userEmail: evohomeOwner.email }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    expect(
      (await listPendingWorkspaceInvitations(agency.id)).map((item) => item.email),
    ).not.toContain("owner@evo-home.test");
  });

  it("an admin of one workspace cannot revoke another workspace's invitation", async () => {
    const invitation = await inviteToWorkspace({
      workspaceId: agency.id,
      actorId: newOwner.id,
      data: { email: "colleague@example.test", roleId: await agentRoleId(agency.id) },
    });

    await expect(
      revokeWorkspaceInvitation({
        workspaceId: evohome.id,
        invitationId: invitation.id,
        actorId: evohomeOwner.id,
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect((await listPendingWorkspaceInvitations(agency.id)).map((item) => item.id)).toContain(
      invitation.id,
    );
  });

  it("accepting creates an active membership with the invited role", async () => {
    const roleId = await agentRoleId(agency.id);
    await inviteToWorkspace({
      workspaceId: agency.id,
      actorId: newOwner.id,
      data: { email: "owner@evo-home.test", roleId },
    });

    const result = await acceptWorkspaceInvitation({
      token: lastTokenFor("owner@evo-home.test"),
      userId: evohomeOwner.id,
      userEmail: evohomeOwner.email,
    });

    expect(result.workspaceSlug).toBe(agency.slug);
    const membership = await requireMembership(agency.id, evohomeOwner.id);
    expect(membership.roleId).toBe(roleId);
    await expect(
      inviteToWorkspace({
        workspaceId: agency.id,
        actorId: newOwner.id,
        data: { email: "owner@evo-home.test", roleId },
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("existing active memberships keep working", async () => {
    const legacyMember = await createGoogleUser("legacy.agent@evo-home.test", "Legacy Agent");
    await createMembership({
      userId: legacyMember.id,
      workspaceId: evohome.id,
      roleId: await agentRoleId(evohome.id),
      status: "active",
      joinedAt: new Date("2025-06-01T00:00:00Z"),
    });

    await expect(requireMembership(evohome.id, legacyMember.id)).resolves.toMatchObject({
      status: "active",
    });
    await expect(requireMembership(evohome.id, evohomeOwner.id)).resolves.toMatchObject({
      status: "active",
    });
    expect(
      (await listActiveWorkspacesForUser(legacyMember.id)).map((workspace) => workspace.slug),
    ).toEqual([evohome.slug]);
  });
});
