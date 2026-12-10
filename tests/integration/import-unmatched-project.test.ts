import { beforeAll, describe, expect, it } from "vitest";

import { DictionaryItemModel } from "@/models/dictionary-item";
import { LeadModel } from "@/models/lead";
import { ProjectModel } from "@/models/project";
import {
  createImportJobForWorkspace,
  executeImportJobForWorkspace,
  getImportJobDetails,
  saveImportJobMapping,
  validateImportJob,
} from "@/server/services/imports";

import { createGoogleUser, createWorkspace } from "./helpers";

async function createProject(workspaceId: string, createdBy: string, name: string) {
  const project = await ProjectModel.create({ workspaceId, name, createdBy });
  return project._id.toString();
}

async function runLeadImport(workspaceId: string, actorId: string, csv: string) {
  const fileData = Buffer.from(csv, "utf8");
  const parsed = await createImportJobForWorkspace({
    workspaceId,
    actorId,
    entityType: "lead",
    fileName: "leads.csv",
    fileSize: fileData.length,
    mimeType: "text/csv",
    fileData,
  });
  const jobId = parsed.job.id;

  const status = await DictionaryItemModel.findOne({
    workspaceId,
    type: "lead_status",
    isActive: true,
  }).lean();

  await saveImportJobMapping(workspaceId, jobId, {
    mappings: parsed.columns.map((column) => ({
      sourceColumnIndex: column.index,
      targetField: column.suggestedField,
    })),
    defaults: { statusId: status!._id.toString() },
  });
  await validateImportJob(workspaceId, jobId, "CHF", actorId);

  const result = await executeImportJobForWorkspace(workspaceId, jobId, actorId, "CHF", {
    mode: "valid_rows_only",
    triggerAutomationForImportedLeads: false,
  });
  return { jobId, result };
}

describe("lead import with project names that do not match", () => {
  let ownerId: string;
  let workspaceId: string;
  let foreignProjectId: string;

  beforeAll(async () => {
    const owner = await createGoogleUser("new.owner@example.test", "New Owner");
    const evohomeOwner = await createGoogleUser("owner@evo-home.test", "Evohome Owner");
    ownerId = owner.id;
    workspaceId = (await createWorkspace(owner.id, "Her Agency")).id;
    await createProject(workspaceId, owner.id, "Lakeside Residences");

    const evohomeId = (await createWorkspace(evohomeOwner.id, "Evohome")).id;
    foreignProjectId = await createProject(evohomeId, evohomeOwner.id, "Evohome Tower");
  });

  it("imports valid rows and reports unmatched or foreign projects as row errors", async () => {
    const csv = [
      "First Name,Last Name,Email,Project",
      "Anna,Valid,anna@example.test,Lakeside Residences",
      "Ben,Unknown,ben@example.test,Nonexistent Tower",
      `Cara,Foreign,cara@example.test,${foreignProjectId}`,
      "Dan,Valid,dan@example.test,lakeside residences",
    ].join("\n");

    const { jobId, result } = await runLeadImport(workspaceId, ownerId, csv);

    expect(result.createdCount).toBe(2);
    expect(result.skippedCount).toBe(2);
    expect(result.failedCount).toBe(0);
    expect(result.job.status).toBe("completed_with_errors");

    const byRow = new Map(result.rowResults.map((row) => [row.rowNumber, row]));
    expect(byRow.get(1)?.status).toBe("created");
    expect(byRow.get(2)).toMatchObject({
      status: "skipped",
      errors: [expect.objectContaining({ message: 'Unknown project "Nonexistent Tower".' })],
    });
    expect(byRow.get(3)).toMatchObject({
      status: "skipped",
      errors: [expect.objectContaining({ message: `Unknown project "${foreignProjectId}".` })],
    });
    expect(byRow.get(4)?.status).toBe("created");

    expect(await LeadModel.countDocuments({ workspaceId })).toBe(2);
    expect(await LeadModel.countDocuments({ projectId: foreignProjectId })).toBe(0);

    const details = await getImportJobDetails(workspaceId, jobId);
    expect(details.job.status).toBe("completed_with_errors");
    expect(details.rowResults).toHaveLength(4);
  });
});
