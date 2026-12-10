import "server-only";

import mongoose from "mongoose";

import { connectDb } from "@/server/db/mongoose";
import {
  WorkspaceInvitationModel,
  type WorkspaceInvitationDocument,
  type WorkspaceInvitationStatus,
} from "@/models/workspace-invitation";
import { withWorkspaceScope } from "@/server/workspaces/with-workspace-scope";

export type WorkspaceInvitationRecord = {
  id: string;
  workspaceId: string;
  email: string;
  roleId: string;
  status: WorkspaceInvitationStatus;
  expiresAt: Date;
  invitedBy: string;
  lastSentAt: Date;
  respondedBy: string | null;
  respondedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

function toRecord(doc: WorkspaceInvitationDocument): WorkspaceInvitationRecord {
  return {
    id: doc._id.toString(),
    workspaceId: doc.workspaceId.toString(),
    email: doc.email,
    roleId: doc.roleId.toString(),
    status: doc.status as WorkspaceInvitationStatus,
    expiresAt: doc.expiresAt,
    invitedBy: doc.invitedBy.toString(),
    lastSentAt: doc.lastSentAt,
    respondedBy: doc.respondedBy?.toString() ?? null,
    respondedAt: doc.respondedAt ?? null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

/**
 * Create the pending invitation for this email, or refresh the existing one
 * with a new token, role and expiry. At most one pending invitation exists per
 * workspace and email.
 */
export async function upsertPendingWorkspaceInvitation(input: {
  workspaceId: string;
  email: string;
  roleId: string;
  tokenHash: string;
  expiresAt: Date;
  invitedBy: string;
}): Promise<WorkspaceInvitationRecord> {
  await connectDb();
  const email = input.email.toLowerCase().trim();
  const now = new Date();

  const doc = await WorkspaceInvitationModel.findOneAndUpdate(
    withWorkspaceScope(input.workspaceId, { email, status: "pending" }),
    {
      $set: {
        roleId: input.roleId,
        tokenHash: input.tokenHash,
        expiresAt: input.expiresAt,
        invitedBy: input.invitedBy,
        lastSentAt: now,
      },
      $setOnInsert: {
        workspaceId: input.workspaceId,
        email,
        status: "pending",
      },
    },
    { upsert: true, new: true, runValidators: true },
  ).lean<WorkspaceInvitationDocument>();

  return toRecord(doc);
}

export async function findPendingWorkspaceInvitations(
  workspaceId: string,
): Promise<WorkspaceInvitationRecord[]> {
  await connectDb();
  const docs = await WorkspaceInvitationModel.find(
    withWorkspaceScope(workspaceId, { status: "pending" }),
  )
    .sort({ createdAt: -1 })
    .lean<WorkspaceInvitationDocument[]>();
  return docs.map(toRecord);
}

export async function findWorkspaceInvitationByTokenHash(
  tokenHash: string,
): Promise<WorkspaceInvitationRecord | null> {
  await connectDb();
  const doc = await WorkspaceInvitationModel.findOne({
    tokenHash,
  }).lean<WorkspaceInvitationDocument>();
  return doc ? toRecord(doc) : null;
}

/**
 * Move a pending invitation to its final state. Conditional on `pending` so a
 * revoked or already-answered invitation can never be accepted.
 */
export async function closePendingWorkspaceInvitation(input: {
  workspaceId: string;
  invitationId: string;
  status: Exclude<WorkspaceInvitationStatus, "pending">;
  actorId: string;
}): Promise<WorkspaceInvitationRecord | null> {
  if (!mongoose.isValidObjectId(input.invitationId)) {
    return null;
  }

  await connectDb();
  const doc = await WorkspaceInvitationModel.findOneAndUpdate(
    withWorkspaceScope(input.workspaceId, { _id: input.invitationId, status: "pending" }),
    {
      $set: {
        status: input.status,
        respondedBy: input.actorId,
        respondedAt: new Date(),
      },
    },
    { new: true },
  ).lean<WorkspaceInvitationDocument>();
  return doc ? toRecord(doc) : null;
}
