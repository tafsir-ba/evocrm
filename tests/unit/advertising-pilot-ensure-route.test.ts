import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/workspaces/require-workspace-api-access", () => ({
  requireWorkspaceMemberApiAccess: vi.fn(),
}));

vi.mock("@/server/services/advertising-meta-sync", () => ({
  ensurePilotGrowthCampaignForWorkspace: vi.fn(),
}));

import { POST } from "@/app/api/workspaces/[workspaceSlug]/advertising/pilot/ensure/route";
import { ensurePilotGrowthCampaignForWorkspace } from "@/server/services/advertising-meta-sync";
import { requireWorkspaceMemberApiAccess } from "@/server/workspaces/require-workspace-api-access";

function memberAccess(workspace: { id: string; slug: string; name: string }) {
  return {
    userId: "user-1",
    workspace,
    membership: { id: "m1" },
    permissions: ["advertising:create"],
    accessMode: "member" as const,
    isWorkspaceAdmin: true,
  };
}

describe("POST advertising pilot ensure", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(ensurePilotGrowthCampaignForWorkspace).mockResolvedValue({
      id: "campaign-1",
    } as never);
  });

  it("refuses to create the Satigny pilot in a customer workspace", async () => {
    vi.mocked(requireWorkspaceMemberApiAccess).mockResolvedValue(
      memberAccess({
        id: "workspace-2",
        slug: "north-agency",
        name: "North Agency",
      }) as never,
    );

    const response = await POST(new Request("http://localhost/pilot"), {
      params: Promise.resolve({ workspaceSlug: "north-agency" }),
    });

    expect(response.status).toBe(404);
    const payload = await response.json();
    expect(payload.error.code).toBe("NOT_FOUND");
    expect(ensurePilotGrowthCampaignForWorkspace).not.toHaveBeenCalled();
  });

  it("still creates the pilot for an Evohome workspace", async () => {
    vi.mocked(requireWorkspaceMemberApiAccess).mockResolvedValue(
      memberAccess({
        id: "workspace-1",
        slug: "evo-crm",
        name: "Evo CRM",
      }) as never,
    );

    const response = await POST(new Request("http://localhost/pilot"), {
      params: Promise.resolve({ workspaceSlug: "evo-crm" }),
    });

    expect(response.status).toBe(201);
    expect(ensurePilotGrowthCampaignForWorkspace).toHaveBeenCalledWith({
      workspaceId: "workspace-1",
      actorId: "user-1",
    });
  });
});
