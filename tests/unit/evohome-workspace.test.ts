import { describe, expect, it } from "vitest";

import {
  isEvohomeWorkspace,
  workspaceDocumentTitle,
} from "@/lib/evohome-workspace";

describe("isEvohomeWorkspace", () => {
  it("matches only the two operator slugs", () => {
    expect(isEvohomeWorkspace({ slug: "evo-crm" })).toBe(true);
    expect(isEvohomeWorkspace({ slug: "evohome-admin-test" })).toBe(true);
    expect(isEvohomeWorkspace({ slug: "EVO-CRM" })).toBe(true);
  });

  it("keeps Evohome wording after a rename, because the slug does not change", () => {
    expect(isEvohomeWorkspace({ slug: "evo-crm", name: "Renamed later" })).toBe(true);
    expect(
      isEvohomeWorkspace({ slug: "evohome-admin-test", name: "Something else" }),
    ).toBe(true);
  });

  it("does not treat a reused Evohome name on a suffixed slug as Evohome", () => {
    expect(isEvohomeWorkspace({ slug: "evo-crm-2", name: "Evo CRM" })).toBe(false);
    expect(
      isEvohomeWorkspace({
        slug: "evohome-admin-test-2",
        name: "Evohome admin test",
      }),
    ).toBe(false);
  });

  it("does not treat a new customer workspace as Evohome", () => {
    expect(isEvohomeWorkspace({ slug: "north-agency" })).toBe(false);
    expect(isEvohomeWorkspace({ slug: "evohome-crm" })).toBe(false);
    expect(isEvohomeWorkspace({ slug: "" })).toBe(false);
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
