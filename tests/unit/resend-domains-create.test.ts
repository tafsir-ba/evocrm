import { beforeEach, describe, expect, it, vi } from "vitest";

const domainsApi = vi.hoisted(() => ({
  create: vi.fn(),
  list: vi.fn(),
  get: vi.fn(),
}));

vi.mock("resend", () => ({
  Resend: class {
    domains = domainsApi;
  },
}));

vi.mock("@/server/env", () => ({
  getEnv: () => ({ RESEND_API_KEY: "re_test_key" }),
}));

import {
  createProviderDomain,
  DOMAIN_ALREADY_REGISTERED_MESSAGE,
} from "@/server/email/resend-domains";

describe("createProviderDomain", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each([
    "Domain evo-home.ch already exists.",
    "The evo-home.ch domain has been registered already.",
  ])("never imports a domain Resend already has (%s)", async (message) => {
    domainsApi.create.mockResolvedValue({
      data: null,
      error: { name: "validation_error", message },
    });

    await expect(createProviderDomain("Evo-Home.ch")).rejects.toMatchObject({
      code: "CONFLICT",
      message: DOMAIN_ALREADY_REGISTERED_MESSAGE,
    });
    expect(domainsApi.create).toHaveBeenCalledWith({ name: "evo-home.ch" });
    expect(domainsApi.list).not.toHaveBeenCalled();
    expect(domainsApi.get).not.toHaveBeenCalled();
  });

  it("returns the newly registered domain", async () => {
    domainsApi.create.mockResolvedValue({
      data: { id: "rd_1", name: "new-agency.ch", status: "not_started", records: [] },
      error: null,
    });

    await expect(createProviderDomain("new-agency.ch")).resolves.toMatchObject({
      id: "rd_1",
      name: "new-agency.ch",
    });
  });
});
