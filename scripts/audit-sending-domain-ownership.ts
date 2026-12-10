/**
 * Read-only report of sending-domain ownership across workspaces.
 *
 * A sending domain belongs to the workspace whose row for it was created first;
 * only that workspace may send from it or remove it from Resend. Run this before
 * deploying the ownership rule to confirm each domain resolves to the expected
 * workspace, and to find domains that more than one workspace holds.
 *
 * Usage:
 *   npm run audit:sending-domains
 *
 * Exits 1 when any domain is held by more than one workspace. Requires MONGODB_URI.
 */
import mongoose from "mongoose";

import { SendingDomainModel } from "../models/sending-domain";
import { WorkspaceModel } from "../models/workspace";

async function main(): Promise<void> {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) {
    throw new Error("Set MONGODB_URI.");
  }

  await mongoose.connect(uri, { autoIndex: false });

  const rows = await SendingDomainModel.find({})
    .select({ workspaceId: 1, domain: 1, status: 1, providerDomainId: 1, createdAt: 1 })
    .sort({ domain: 1, createdAt: 1, _id: 1 })
    .lean();
  const workspaces = await WorkspaceModel.find({
    _id: { $in: [...new Set(rows.map((row) => row.workspaceId.toString()))] },
  })
    .select({ name: 1, slug: 1 })
    .lean();
  const workspaceLabel = new Map(
    workspaces.map((workspace) => [
      workspace._id.toString(),
      `${workspace.name} (${workspace.slug})`,
    ]),
  );

  const byDomain = new Map<string, typeof rows>();
  for (const row of rows) {
    byDomain.set(row.domain, [...(byDomain.get(row.domain) ?? []), row]);
  }

  let sharedCount = 0;
  for (const [domain, holders] of byDomain) {
    const [owner, ...others] = holders;
    if (!owner) continue;
    console.log(
      "[audit:sending-domains]",
      JSON.stringify({
        domain,
        owner: workspaceLabel.get(owner.workspaceId.toString()) ?? owner.workspaceId.toString(),
        ownerStatus: owner.status,
        providerDomainId: owner.providerDomainId,
        blockedHolders: others.map((row) => ({
          workspace: workspaceLabel.get(row.workspaceId.toString()) ?? row.workspaceId.toString(),
          status: row.status,
          providerDomainId: row.providerDomainId,
        })),
      }),
    );
    if (others.length > 0) sharedCount += 1;
  }

  console.log(
    `[audit:sending-domains] ${byDomain.size} domain(s), ${sharedCount} held by more than one workspace.`,
  );

  await mongoose.disconnect();
  if (sharedCount > 0) {
    process.exit(1);
  }
}

main().catch((error: unknown) => {
  console.error("[audit:sending-domains] failed", error);
  process.exit(1);
});
