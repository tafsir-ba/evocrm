import { describe, expect, it } from "vitest";

import {
  isEvohomeWorkspace,
  workspaceDocumentTitle,
} from "@/lib/evohome-workspace";

describe("isEvohomeWorkspace", () => {
  it("matches the operator workspaces by slug or current name", () => {
    expect(isEvohomeWorkspace({ slug: "evo-crm", name: "Evo CRM" })).toBe(true);
    expect(isEvohomeWorkspace({ slug: "evo-crm", name: "Renamed later" })).toBe(
      true,
    );
    expect(
      isEvohomeWorkspace({
        slug: "evohome-admin-test",
        name: "Evohome admin test",
      }),
    ).toBe(true);
    expect(
      isEvohomeWorkspace({
        slug: "evohome-admin-test-2",
        name: "Evohome admin test",
      }),
    ).toBe(true);
    expect(isEvohomeWorkspace({ slug: "EVO-CRM", name: "Other" })).toBe(true);
  });

  it("does not treat a new customer workspace as Evohome", () => {
    expect(
      isEvohomeWorkspace({ slug: "north-agency", name: "North Agency" }),
    ).toBe(false);
    expect(isEvohomeWorkspace({ slug: "evohome-crm", name: "EvoHome CRM" })).toBe(
      false,
    );
    expect(isEvohomeWorkspace({ slug: "", name: "" })).toBe(false);
  });
});

describe("workspaceDocumentTitle", () => {
  it("keeps the EvoHome CRM suffix for operator workspaces", () => {
    expect(workspaceDocumentTitle(true)).toEqual({
      template: "%s — EvoHome CRM",
      default: "EvoHome CRM",
    });
  });

  it("drops the product name for every other workspace", () => {
    expect(workspaceDocumentTitle(false)).toEqual({
      template: "%s",
      default: "Workspace",
    });
  });
});
