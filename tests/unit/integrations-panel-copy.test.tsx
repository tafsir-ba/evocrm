import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { IntegrationsPanel } from "@/components/settings/integrations-panel";

describe("IntegrationsPanel HubSpot wording", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({ data: { integrations: [], projects: [] } }),
      })),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("uses workspace wording outside Evohome", async () => {
    render(<IntegrationsPanel workspaceSlug="north-agency" canUpdate={false} />);

    expect(
      await screen.findByText(/create leads in this workspace automatically/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/fallback workspace project/i)).toBeInTheDocument();
    expect(screen.queryByText(/Evohome/i)).not.toBeInTheDocument();
  });

  it("keeps Evohome wording for an Evohome workspace", async () => {
    render(<IntegrationsPanel workspaceSlug="evo-crm" canUpdate={false} />);

    expect(await screen.findByText(/create Evohome leads automatically/i)).toBeInTheDocument();
    expect(screen.getByText(/fallback Evohome project/i)).toBeInTheDocument();
  });
});
