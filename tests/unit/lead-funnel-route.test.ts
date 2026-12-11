import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/workspaces/require-workspace-api-access", () => ({
  requireWorkspaceApiAccess: vi.fn(),
}));

vi.mock("@/server/permissions/require-project-access", () => ({
  requireProjectAccess: vi.fn(),
}));

vi.mock("@/server/repositories/projects", () => ({
  findProjectById: vi.fn(),
}));

vi.mock("@/server/services/lead-funnel", () => ({
  getProjectLeadFunnel: vi.fn(),
}));

import { GET } from "@/app/api/workspaces/[workspaceSlug]/projects/[projectId]/lead-funnel/route";
import { findProjectById } from "@/server/repositories/projects";
import { getProjectLeadFunnel } from "@/server/services/lead-funnel";
import { requireWorkspaceApiAccess } from "@/server/workspaces/require-workspace-api-access";

const access = {
  userId: "user-1",
  workspace: { id: "workspace-1", slug: "demo", name: "Demo" },
  membership: { id: "m1" },
  permissions: ["lead:read"],
  accessMode: "member" as const,
  isWorkspaceAdmin: false,
};

const routeContext = (projectId: string) => ({
  params: Promise.resolve({ workspaceSlug: "demo", projectId }),
});

describe("GET project lead funnel", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(requireWorkspaceApiAccess).mockResolvedValue(access as never);
  });

  it("returns not found when the project is outside the workspace", async () => {
    vi.mocked(findProjectById).mockResolvedValue(null);

    const response = await GET(
      new Request("http://localhost/lead-funnel"),
      routeContext("507f1f77bcf86cd799439099"),
    );

    expect(response.status).toBe(404);
    const payload = await response.json();
    expect(payload.error.code).toBe("NOT_FOUND");
    expect(payload.error.message).toBe("Project not found.");
    expect(findProjectById).toHaveBeenCalledWith(
      "workspace-1",
      "507f1f77bcf86cd799439099",
    );
    expect(getProjectLeadFunnel).not.toHaveBeenCalled();
  });

  it("returns the funnel when the project belongs to the workspace", async () => {
    vi.mocked(findProjectById).mockResolvedValue({ id: "507f1f77bcf86cd799439011" } as never);
    vi.mocked(getProjectLeadFunnel).mockResolvedValue({ stages: [] } as never);

    const response = await GET(
      new Request("http://localhost/lead-funnel"),
      routeContext("507f1f77bcf86cd799439011"),
    );

    expect(response.status).toBe(200);
    expect(getProjectLeadFunnel).toHaveBeenCalledWith({
      workspaceId: "workspace-1",
      projectId: "507f1f77bcf86cd799439011",
      range: "all",
    });
  });
});
