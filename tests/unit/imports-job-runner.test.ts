import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/repositories/import-row-results", () => ({
  findImportRowResults: vi.fn(),
}));

vi.mock("@/server/repositories/import-jobs", () => ({
  updateImportJobExecution: vi.fn(),
}));

vi.mock("@/server/repositories/leads", () => ({
  findActiveLeadByEmailNormalized: vi.fn(),
}));

import { executeImportJob } from "@/server/imports/import-job-runner";
import type { ImportEntityConfig } from "@/server/imports/import-entity-config";
import { findImportRowResults } from "@/server/repositories/import-row-results";
import { updateImportJobExecution } from "@/server/repositories/import-jobs";
import { findActiveLeadByEmailNormalized } from "@/server/repositories/leads";

const job = {
  id: "import-1",
  workspaceId: "ws-1",
  entityType: "lead" as const,
  status: "processing" as const,
  fileName: "leads.csv",
  fileSize: 100,
  mimeType: "text/csv",
  uploadedBy: "user-1",
  storageKey: "imports/leads.csv",
  storageProvider: "gridfs" as const,
  sheetName: null,
  headerRowIndex: 0,
  hasHeaderRow: true,
  detectedColumns: [],
  previewRows: [],
  mappings: [],
  defaults: {},
  rowOverrides: {},
  totalRows: 2,
  validRows: 2,
  warningRows: 0,
  errorRows: 0,
  validationIssues: [],
  createdCount: 0,
  skippedCount: 0,
  failedCount: 0,
  startedAt: new Date(),
  completedAt: null,
  errorMessage: null,
  newsletterCampaignId: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const entityConfig: ImportEntityConfig = {
  entityType: "lead",
  label: "Lead",
  requiredPermission: "lead:create",
  fields: [],
  buildCreateInput: vi.fn(async (row) => row),
  createRecord: vi.fn(async () => ({ entityId: "lead-2", warnings: [] })),
};

describe("executeImportJob idempotency", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(updateImportJobExecution).mockResolvedValue(job);
  });

  it("skips rows that were already created during stale reclaim", async () => {
    vi.mocked(findImportRowResults).mockResolvedValue([
      {
        rowNumber: 1,
        status: "created",
        entityId: "lead-1",
        errors: [],
        warnings: [],
      },
    ]);

    const result = await executeImportJob(
      job,
      entityConfig,
      {
        workspaceId: "ws-1",
        actorId: "user-1",
        defaultCurrency: "EUR",
        dictionaryLookup: new Map(),
        projectLookup: new Map(),
        memberLookup: new Map(),
        tagLookup: new Map(),
      },
      {
        summary: { totalRows: 2, validRows: 2, warningRows: 0, errorRows: 0 },
        issues: [],
        normalizedRows: [
          {
            rowNumber: 1,
            rawRow: { firstName: "Existing" },
            row: { firstName: "Existing" },
            status: "valid",
            issues: [],
          },
          {
            rowNumber: 2,
            rawRow: { firstName: "New" },
            row: { firstName: "New" },
            status: "valid",
            issues: [],
          },
        ],
      },
      "valid_rows_only",
    );

    expect(entityConfig.createRecord).toHaveBeenCalledTimes(1);
    expect(result.createdCount).toBe(2);
    expect(result.rowResults).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ rowNumber: 1, status: "created", entityId: "lead-1" }),
        expect.objectContaining({ rowNumber: 2, status: "created", entityId: "lead-2" }),
      ]),
    );
  });

  it("passes triggerAutomationForImportedLeads through import context to createRecord", async () => {
    vi.mocked(findImportRowResults).mockResolvedValue([]);

    await executeImportJob(
      job,
      entityConfig,
      {
        workspaceId: "ws-1",
        actorId: "user-1",
        defaultCurrency: "EUR",
        triggerAutomationForImportedLeads: true,
        dictionaryLookup: new Map(),
        projectLookup: new Map(),
        memberLookup: new Map(),
        tagLookup: new Map(),
      },
      {
        summary: { totalRows: 1, validRows: 1, warningRows: 0, errorRows: 0 },
        issues: [],
        normalizedRows: [
          {
            rowNumber: 1,
            rawRow: { firstName: "New" },
            row: { firstName: "New" },
            status: "valid",
            issues: [],
          },
        ],
      },
      "valid_rows_only",
    );

    expect(entityConfig.createRecord).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        triggerAutomationForImportedLeads: true,
      }),
    );
  });

  it("retains entityId for validation-skipped existing lead duplicates", async () => {
    vi.mocked(findImportRowResults).mockResolvedValue([]);
    vi.mocked(findActiveLeadByEmailNormalized).mockResolvedValue({
      id: "lead-existing",
    } as never);

    const result = await executeImportJob(
      job,
      entityConfig,
      {
        workspaceId: "ws-1",
        actorId: "user-1",
        defaultCurrency: "EUR",
        dictionaryLookup: new Map(),
        projectLookup: new Map([["proj-1", "proj-1"]]),
        memberLookup: new Map(),
        tagLookup: new Map(),
      },
      {
        summary: { totalRows: 1, validRows: 0, warningRows: 0, errorRows: 1 },
        issues: [],
        normalizedRows: [
          {
            rowNumber: 1,
            rawRow: { email: "alex@example.com", projectId: "proj-1" },
            row: { email: "alex@example.com", projectId: "proj-1" },
            status: "error",
            issues: [
              {
                rowNumber: 1,
                field: "email",
                message: "A lead with this email already exists in this project.",
                severity: "error",
              },
            ],
          },
        ],
      },
      "valid_rows_only",
    );

    expect(entityConfig.createRecord).not.toHaveBeenCalled();
    expect(result.skippedCount).toBe(1);
    expect(result.rowResults).toEqual([
      expect.objectContaining({
        rowNumber: 1,
        status: "skipped",
        entityId: "lead-existing",
      }),
    ]);
  });

  it("reports an unmatched project name as a row error and keeps importing", async () => {
    vi.mocked(findImportRowResults).mockResolvedValue([]);

    const result = await executeImportJob(
      job,
      entityConfig,
      {
        workspaceId: "ws-1",
        actorId: "user-1",
        defaultCurrency: "EUR",
        dictionaryLookup: new Map(),
        projectLookup: new Map([["proj-1", "proj-1"]]),
        memberLookup: new Map(),
        tagLookup: new Map(),
      },
      {
        summary: { totalRows: 2, validRows: 1, warningRows: 0, errorRows: 1 },
        issues: [],
        normalizedRows: [
          {
            rowNumber: 1,
            rawRow: { email: "ben@example.com", projectId: "Nonexistent Tower" },
            row: { email: "ben@example.com", projectId: "Nonexistent Tower" },
            status: "error",
            issues: [
              {
                rowNumber: 1,
                field: "projectId",
                message: 'Unknown project "Nonexistent Tower".',
                severity: "error",
              },
            ],
          },
          {
            rowNumber: 2,
            rawRow: { email: "anna@example.com", projectId: "proj-1" },
            row: { email: "anna@example.com", projectId: "proj-1" },
            status: "valid",
            issues: [],
          },
        ],
      },
      "valid_rows_only",
    );

    expect(findActiveLeadByEmailNormalized).not.toHaveBeenCalled();
    expect(result.createdCount).toBe(1);
    expect(result.skippedCount).toBe(1);
    expect(result.rowResults[0]).toMatchObject({
      rowNumber: 1,
      status: "skipped",
      entityId: null,
      errors: [expect.objectContaining({ message: 'Unknown project "Nonexistent Tower".' })],
    });
    expect(updateImportJobExecution).toHaveBeenCalledWith(
      "import-1",
      "ws-1",
      expect.objectContaining({ status: "completed_with_errors", createdCount: 1 }),
    );
  });
});
