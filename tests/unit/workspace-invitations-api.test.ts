import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/auth/require-auth", () => ({
  requireAuth: vi.fn(),
}));

vi.mock("@/server/workspaces/require-workspace-api-access", () => ({
  requireWorkspaceMemberApiAccess: vi.fn(),
}));

vi.mock("@/server/services/workspace-invitations", () => ({
  inviteToWorkspace: vi.fn(),
  listPendingWorkspaceInvitations: vi.fn(),
  revokeWorkspaceInvitation: vi.fn(),
  previewWorkspaceInvitation: vi.fn(),
  acceptWorkspaceInvitation: vi.fn(),
  declineWorkspaceInvitation: vi.fn(),
}));

import { POST as respondToInvitation } from "@/app/api/invitations/workspace/route";
import { DELETE as revokeInvitation } from "@/app/api/workspaces/[workspaceSlug]/invitations/[invitationId]/route";
import { POST as createInvitation } from "@/app/api/workspaces/[workspaceSlug]/invitations/route";
import { requireAuth } from "@/server/auth/require-auth";
import { AppError } from "@/server/errors";
import {
  acceptWorkspaceInvitation,
  inviteToWorkspace,
} from "@/server/services/workspace-invitations";
import { requireWorkspaceMemberApiAccess } from "@/server/workspaces/require-workspace-api-access";

const params = Promise.resolve({ workspaceSlug: "her-agency" });

function jsonRequest(url: string, body: unknown, method = "POST"): Request {
  return new Request(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("workspace invitation API", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("requires users:manage to invite", async () => {
    vi.mocked(requireWorkspaceMemberApiAccess).mockRejectedValue(
      new AppError("PERMISSION_DENIED", "Permission denied."),
    );

    const response = await createInvitation(
      jsonRequest("http://localhost/api/workspaces/her-agency/invitations", {
        email: "someone@example.com",
        roleId: "507f1f77bcf86cd799439011",
      }),
      { params },
    );

    expect(response.status).toBe(403);
    expect(requireWorkspaceMemberApiAccess).toHaveBeenCalledWith("her-agency", "users:manage");
    expect(inviteToWorkspace).not.toHaveBeenCalled();
  });

  it("invites with the server-resolved workspace id", async () => {
    vi.mocked(requireWorkspaceMemberApiAccess).mockResolvedValue({
      userId: "user-1",
      workspace: { id: "ws-1" },
    } as never);
    vi.mocked(inviteToWorkspace).mockResolvedValue({
      id: "inv-1",
      email: "someone@example.com",
    } as never);

    const response = await createInvitation(
      jsonRequest("http://localhost/api/workspaces/her-agency/invitations", {
        email: "someone@example.com",
        roleId: "507f1f77bcf86cd799439011",
        workspaceId: "attacker-chosen",
      }),
      { params },
    );

    expect(response.status).toBe(201);
    expect(inviteToWorkspace).toHaveBeenCalledWith({
      workspaceId: "ws-1",
      actorId: "user-1",
      data: { email: "someone@example.com", roleId: "507f1f77bcf86cd799439011" },
    });
  });

  it("requires users:manage to revoke", async () => {
    vi.mocked(requireWorkspaceMemberApiAccess).mockRejectedValue(
      new AppError("PERMISSION_DENIED", "Permission denied."),
    );

    const response = await revokeInvitation(
      new Request("http://localhost/api/workspaces/her-agency/invitations/inv-1", {
        method: "DELETE",
      }),
      { params: Promise.resolve({ workspaceSlug: "her-agency", invitationId: "inv-1" }) },
    );

    expect(response.status).toBe(403);
  });

  it("requires a signed-in user to respond to an invitation", async () => {
    vi.mocked(requireAuth).mockRejectedValue(
      new AppError("UNAUTHENTICATED", "Authentication required."),
    );

    const response = await respondToInvitation(
      jsonRequest("http://localhost/api/invitations/workspace", {
        token: "abc",
        action: "accept",
      }),
    );

    expect(response.status).toBe(401);
    expect(acceptWorkspaceInvitation).not.toHaveBeenCalled();
  });

  it("accepts as the signed-in account, never a client-supplied identity", async () => {
    vi.mocked(requireAuth).mockResolvedValue({
      user: { id: "user-9", email: "owner@evo-home.ch" },
    });
    vi.mocked(acceptWorkspaceInvitation).mockResolvedValue({
      workspaceSlug: "her-agency",
      workspaceName: "Her Agency",
    });

    const response = await respondToInvitation(
      jsonRequest("http://localhost/api/invitations/workspace", {
        token: "abc",
        action: "accept",
        userEmail: "someone-else@example.com",
      }),
    );

    expect(response.status).toBe(200);
    expect(acceptWorkspaceInvitation).toHaveBeenCalledWith({
      token: "abc",
      userId: "user-9",
      userEmail: "owner@evo-home.ch",
    });
  });
});
