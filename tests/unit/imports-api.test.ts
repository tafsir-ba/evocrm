import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/workspaces/require-workspace-api-access", () => ({
  requireWorkspaceApiAccess: vi.fn(),
}));

vi.mock("@/server/services/imports", () => ({
  getImportConfigForEntity: vi.fn(),
  createImportJobForWorkspace: vi.fn(),
}));

import { GET as getImportConfig } from "@/app/api/workspaces/[workspaceSlug]/imports/config/route";
import { POST as postImport } from "@/app/api/workspaces/[workspaceSlug]/imports/route";
import { requireWorkspaceApiAccess } from "@/server/workspaces/require-workspace-api-access";
import {
  createImportJobForWorkspace,
  getImportConfigForEntity,
} from "@/server/services/imports";
import { AppError } from "@/server/errors";

describe("import API routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns import config for lead:create member", async () => {
    vi.mocked(requireWorkspaceApiAccess).mockResolvedValue({
      userId: "user-1",
      workspace: {
        id: "workspace-1",
        slug: "demo",
        name: "Demo",
        timezone: "UTC",
        defaultCurrency: "EUR",
      },
      membership: {
        id: "m1",
        userId: "user-1",
        workspaceId: "workspace-1",
        roleId: "role-1",
        status: "active",
        permissions: ["lead:create"],
      },
      permissions: ["lead:create"],
      accessMode: "member" as const,
      isWorkspaceAdmin: false,
    } as never);
    vi.mocked(getImportConfigForEntity).mockReturnValue({
      entityType: "lead",
      label: "Lead",
      fields: [],
    });

    const response = await getImportConfig(
      new Request("http://localhost/api/workspaces/demo/imports/config?entityType=lead"),
      { params: Promise.resolve({ workspaceSlug: "demo" }) },
    );

    expect(response.status).toBe(200);
    const payload = await response.json();
    expect(payload.data.entityType).toBe("lead");
    expect(requireWorkspaceApiAccess).toHaveBeenCalledWith("demo", "lead:create");
  });

  it("returns validation error for invalid entity type", async () => {
    const response = await getImportConfig(
      new Request("http://localhost/api/workspaces/demo/imports/config?entityType=invalid"),
      { params: Promise.resolve({ workspaceSlug: "demo" }) },
    );

    expect(response.status).toBe(400);
  });

  it("returns UNAUTHENTICATED when not logged in", async () => {
    vi.mocked(requireWorkspaceApiAccess).mockRejectedValue(
      new AppError("UNAUTHENTICATED", "Authentication required."),
    );

    const response = await getImportConfig(
      new Request("http://localhost/api/workspaces/demo/imports/config?entityType=lead"),
      { params: Promise.resolve({ workspaceSlug: "demo" }) },
    );

    expect(response.status).toBe(401);
  });
});

const importAccess = {
  userId: "user-1",
  workspace: {
    id: "workspace-1",
    slug: "demo",
    name: "Demo",
    timezone: "UTC",
    defaultCurrency: "EUR",
  },
  membership: {
    id: "m1",
    userId: "user-1",
    workspaceId: "workspace-1",
    roleId: "role-1",
    status: "active",
    permissions: ["lead:create"],
  },
  permissions: ["lead:create"],
  accessMode: "member" as const,
  isWorkspaceAdmin: false,
};

describe("POST /imports", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(requireWorkspaceApiAccess).mockResolvedValue(importAccess as never);
    vi.mocked(createImportJobForWorkspace).mockResolvedValue({ id: "job-1" } as never);
  });

  it("returns 400 for a non-multipart body after the access check", async () => {
    const response = await postImport(
      new Request("http://localhost/api/workspaces/demo/imports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entityType: "lead" }),
      }),
      { params: Promise.resolve({ workspaceSlug: "demo" }) },
    );

    expect(response.status).toBe(400);
    const payload = await response.json();
    expect(payload.error.code).toBe("VALIDATION_ERROR");
    expect(requireWorkspaceApiAccess).toHaveBeenCalledTimes(1);
    expect(requireWorkspaceApiAccess).toHaveBeenCalledWith("demo", [
      "lead:create",
      "property:create",
    ]);
    expect(createImportJobForWorkspace).not.toHaveBeenCalled();
  });

  it("returns 401 before reading a non-multipart body when signed out", async () => {
    vi.mocked(requireWorkspaceApiAccess).mockRejectedValue(
      new AppError("UNAUTHENTICATED", "Authentication required."),
    );

    const response = await postImport(
      new Request("http://localhost/api/workspaces/demo/imports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nope: true }),
      }),
      { params: Promise.resolve({ workspaceSlug: "demo" }) },
    );

    expect(response.status).toBe(401);
    expect(createImportJobForWorkspace).not.toHaveBeenCalled();
  });

  it("returns 400 when a multipart body cannot be parsed", async () => {
    const request = {
      headers: new Headers({ "content-type": "multipart/form-data; boundary=----test" }),
      formData: async () => {
        throw new TypeError("Failed to parse body as FormData.");
      },
    } as unknown as Request;

    const response = await postImport(request, {
      params: Promise.resolve({ workspaceSlug: "demo" }),
    });

    expect(response.status).toBe(400);
    const payload = await response.json();
    expect(payload.error.code).toBe("VALIDATION_ERROR");
    expect(createImportJobForWorkspace).not.toHaveBeenCalled();
  });

  it("accepts a multipart upload after access checks", async () => {
    const form = new FormData();
    form.set("entityType", "lead");
    form.set(
      "file",
      new File(["email\na@b.ch\n"], "leads.csv", { type: "text/csv" }),
    );
    const request = {
      headers: new Headers({ "content-type": "multipart/form-data; boundary=----test" }),
      formData: async () => form,
    } as unknown as Request;

    const response = await postImport(request, {
      params: Promise.resolve({ workspaceSlug: "demo" }),
    });

    expect(response.status).toBe(201);
    expect(requireWorkspaceApiAccess).toHaveBeenNthCalledWith(2, "demo", "lead:create");
    expect(createImportJobForWorkspace).toHaveBeenCalledOnce();
  });
});
