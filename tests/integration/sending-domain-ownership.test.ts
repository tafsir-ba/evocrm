import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const fakeResend = vi.hoisted(() => {
  type FakeDomain = { id: string; name: string; status: string };
  const domains = new Map<string, FakeDomain>();
  const removed: string[] = [];
  let counter = 0;

  const toData = (domain: FakeDomain) => ({
    ...domain,
    records: [
      {
        record: "DKIM",
        name: `resend._domainkey.${domain.name}`,
        type: "TXT",
        value: "p=fake",
        status: domain.status === "verified" ? "verified" : "pending",
      },
    ],
  });

  const api = {
    create: vi.fn(async ({ name }: { name: string }) => {
      if (domains.has(name)) {
        return {
          data: null,
          error: { name: "validation_error", message: `Domain ${name} already exists.` },
        };
      }
      counter += 1;
      const domain = { id: `rd_${counter}`, name, status: "not_started" };
      domains.set(name, domain);
      return { data: toData(domain), error: null };
    }),
    list: vi.fn(async () => ({
      data: { data: [...domains.values()].map(toData) },
      error: null,
    })),
    get: vi.fn(async (id: string) => {
      const domain = [...domains.values()].find((item) => item.id === id);
      return domain
        ? { data: toData(domain), error: null }
        : { data: null, error: { name: "not_found", message: "Domain not found" } };
    }),
    verify: vi.fn(async () => ({ data: {}, error: null })),
    remove: vi.fn(async (id: string) => {
      removed.push(id);
      for (const [name, domain] of domains) {
        if (domain.id === id) domains.delete(name);
      }
      return { data: {}, error: null };
    }),
  };

  return {
    api,
    removed,
    seed(name: string, status = "verified") {
      counter += 1;
      const domain = { id: `rd_${counter}`, name, status };
      domains.set(name, domain);
      return domain;
    },
    exists: (name: string) => domains.has(name),
  };
});

vi.mock("resend", () => ({
  Resend: class {
    domains = fakeResend.api;
  },
}));

process.env.RESEND_API_KEY = "re_local_fake_key";

import { SendingDomainModel } from "@/models/sending-domain";
import {
  assertVerifiedSenderEmail,
  createSendingDomainForWorkspace,
  deleteSendingDomainForWorkspace,
} from "@/server/services/sending-domains";

import { createGoogleUser, createWorkspace } from "./helpers";

async function storeDomain(input: {
  workspaceId: string;
  domain: string;
  providerDomainId: string;
  createdAt: Date;
}) {
  const doc = await SendingDomainModel.create({
    workspaceId: input.workspaceId,
    domain: input.domain,
    provider: "resend",
    providerDomainId: input.providerDomainId,
    status: "verified",
    defaultSenderEmail: `hello@${input.domain}`,
    verifiedAt: input.createdAt,
    createdAt: input.createdAt,
  });
  return doc._id.toString();
}

describe("sending domains are owned by exactly one workspace", () => {
  let evohomeId: string;
  let outsiderId: string;
  let evohomeUserId: string;
  let outsiderUserId: string;

  beforeAll(async () => {
    const evohomeOwner = await createGoogleUser("owner@evo-home.test", "Evohome Owner");
    const outsider = await createGoogleUser("new.owner@example.test", "New Owner");
    evohomeUserId = evohomeOwner.id;
    outsiderUserId = outsider.id;
    evohomeId = (await createWorkspace(evohomeOwner.id, "Evohome")).id;
    outsiderId = (await createWorkspace(outsider.id, "Outsider Agency")).id;
  });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("refuses to import a domain another workspace already stores, and Evohome keeps sending", async () => {
    const providerDomain = fakeResend.seed("evo-home.test");
    const evohomeDomainId = await storeDomain({
      workspaceId: evohomeId,
      domain: "evo-home.test",
      providerDomainId: providerDomain.id,
      createdAt: new Date("2026-01-01T00:00:00Z"),
    });

    await expect(
      createSendingDomainForWorkspace(outsiderId, outsiderUserId, { domain: "evo-home.test" }),
    ).rejects.toMatchObject({ code: "CONFLICT" });

    expect(fakeResend.api.create).not.toHaveBeenCalled();
    expect(fakeResend.api.list).not.toHaveBeenCalled();
    expect(await SendingDomainModel.countDocuments({ workspaceId: outsiderId })).toBe(0);
    await expect(
      assertVerifiedSenderEmail(evohomeId, evohomeDomainId, "hello@evo-home.test"),
    ).resolves.toMatchObject({ domain: "evo-home.test" });
  });

  it("refuses to import a verified domain that exists in Resend but in no workspace", async () => {
    fakeResend.seed("platform-sender.test");

    await expect(
      createSendingDomainForWorkspace(outsiderId, outsiderUserId, {
        domain: "platform-sender.test",
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" });

    expect(fakeResend.api.list).not.toHaveBeenCalled();
    expect(fakeResend.api.get).not.toHaveBeenCalled();
    expect(await SendingDomainModel.countDocuments({ domain: "platform-sender.test" })).toBe(0);
  });

  it("blocks sending from, and never deletes in Resend, a domain held by a later duplicate row", async () => {
    const providerDomain = fakeResend.seed("evohome-mail.test");
    const evohomeDomainId = await storeDomain({
      workspaceId: evohomeId,
      domain: "evohome-mail.test",
      providerDomainId: providerDomain.id,
      createdAt: new Date("2026-01-01T00:00:00Z"),
    });
    // A row imported before this fix: same Resend domain, later createdAt.
    const importedRowId = await storeDomain({
      workspaceId: outsiderId,
      domain: "evohome-mail.test",
      providerDomainId: providerDomain.id,
      createdAt: new Date("2026-11-01T00:00:00Z"),
    });

    await expect(
      assertVerifiedSenderEmail(outsiderId, importedRowId, "news@evohome-mail.test"),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });

    await deleteSendingDomainForWorkspace(outsiderId, outsiderUserId, importedRowId);

    expect(fakeResend.api.remove).not.toHaveBeenCalled();
    expect(fakeResend.exists("evohome-mail.test")).toBe(true);
    await expect(
      assertVerifiedSenderEmail(evohomeId, evohomeDomainId, "hello@evohome-mail.test"),
    ).resolves.toMatchObject({ id: evohomeDomainId });
  });

  it("lets a workspace add, use and delete a domain it registered itself", async () => {
    const created = await createSendingDomainForWorkspace(outsiderId, outsiderUserId, {
      domain: "outsider-agency.test",
    });
    expect(created.workspaceId).toBe(outsiderId);

    await expect(
      createSendingDomainForWorkspace(evohomeId, evohomeUserId, {
        domain: "outsider-agency.test",
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" });

    await SendingDomainModel.updateOne({ _id: created.id }, { $set: { status: "verified" } });
    await expect(
      assertVerifiedSenderEmail(outsiderId, created.id, "hello@outsider-agency.test"),
    ).resolves.toMatchObject({ id: created.id });

    await deleteSendingDomainForWorkspace(outsiderId, outsiderUserId, created.id);
    expect(fakeResend.api.remove).toHaveBeenCalledWith(created.providerDomainId);
    expect(fakeResend.exists("outsider-agency.test")).toBe(false);
  });
});
