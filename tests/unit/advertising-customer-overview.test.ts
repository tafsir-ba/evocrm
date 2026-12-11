import { beforeEach, describe, expect, it, vi } from "vitest";

describe("paid ads overview for a customer workspace", () => {
  beforeEach(() => {
    vi.resetModules();
    process.env.ADVERTISING_ENABLED = "true";
  });

  it("uses the workspace project and omits Satigny wording", async () => {
    const findProjectById = vi.fn(async () => ({
      id: "proj-1",
      name: "Lakeside Residences",
      reference: "lakeside",
    }));
    const findAdvertisingCampaigns = vi.fn(async () => []);

    vi.doMock("@/server/repositories/growth-campaigns", () => ({
      findGrowthCampaigns: vi.fn(async () => []),
      createGrowthCampaign: vi.fn(),
      addTrustedDestination: vi.fn(),
    }));
    vi.doMock("@/server/repositories/ad-accounts", () => ({
      findAdAccounts: vi.fn(async () => []),
      upsertAdAccount: vi.fn(),
    }));
    vi.doMock("@/server/repositories/ad-connections", () => ({
      findAdConnections: vi.fn(async () => []),
      findAdConnectionById: vi.fn(),
      createAdConnection: vi.fn(),
      updateAdConnection: vi.fn(),
    }));
    vi.doMock("@/server/repositories/advertising-hierarchy", () => ({
      findAdvertisingCampaigns,
      findAdGroups: vi.fn(async () => []),
      findAds: vi.fn(async () => []),
      findMetricSnapshots: vi.fn(async () => []),
      upsertAdvertisingCampaign: vi.fn(),
      upsertAdGroup: vi.fn(),
      upsertAd: vi.fn(),
      upsertMetricSnapshot: vi.fn(),
    }));
    vi.doMock("@/server/repositories/projects", () => ({
      findProjectById,
      findProjectByReference: vi.fn(),
    }));
    vi.doMock("@/server/services/advertising-attribution", () => ({
      lastTouchAttributionLabel: () => "Last touch",
      summarizeProjectOutcomeFunnel: vi.fn(async () => ({
        attributionModel: "last_touch" as const,
        attributionLabel: "Last touch",
        formLeads: 0,
        qualifiedLeads: 0,
        opportunities: 0,
        wonCount: 0,
        lostCount: 0,
        wonValue: 0,
        pipelineValue: 0,
        costPerFormLead: null,
        costPerQualifiedLead: null,
        roas: null,
        excludedTestLeads: 0,
        exclusionNotice: null,
      })),
    }));
    vi.doMock("@/server/repositories/integrations", () => ({
      findIntegrations: vi.fn(async () => []),
    }));

    const { getGrowthCampaignOverviewForWorkspace } = await import(
      "@/server/services/advertising-meta-sync"
    );

    const overview = await getGrowthCampaignOverviewForWorkspace({
      workspaceId: "ws-a",
      projectId: "proj-1",
      evohomePilot: false,
    });

    expect(overview.pilot).toEqual({
      projectName: "Lakeside Residences",
      projectReference: "lakeside",
      marketLabel: "",
      countryCode: "",
    });
    expect(overview.nextStepHint).not.toMatch(/Satigny/i);
    expect(JSON.stringify(overview)).not.toMatch(/Satigny/i);
    expect(findAdvertisingCampaigns).not.toHaveBeenCalled();
    expect(findProjectById).toHaveBeenCalledWith("ws-a", "proj-1");
  });
});
