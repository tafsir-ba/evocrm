import "server-only";

import { createAuditLog } from "@/server/audit/create-audit-log";
import { sendCampaignEmail } from "@/server/email/resend";
import { getEnv } from "@/server/env";
import { AppError } from "@/server/errors";
import { assertRoleBelongsToWorkspace } from "@/server/permissions/owner-protection";
import {
  createMembership,
  findMembership,
  reactivateMembership,
} from "@/server/repositories/memberships";
import { findRoleByIdInWorkspace } from "@/server/repositories/roles";
import { findUserByEmail, findUserById } from "@/server/repositories/users";
import {
  closePendingWorkspaceInvitation,
  findPendingWorkspaceInvitations,
  findWorkspaceInvitationByTokenHash,
  upsertPendingWorkspaceInvitation,
  type WorkspaceInvitationRecord,
} from "@/server/repositories/workspace-invitations";
import { findWorkspaceById } from "@/server/repositories/workspaces";
import {
  generateInvitationToken,
  hashInvitationToken,
} from "@/server/services/project-invitation-tokens";
import type { CreateWorkspaceInvitationInput } from "@/server/validation/memberships";

const INVITATION_EXPIRY_DAYS = 7;

export type WorkspaceInvitationListItem = {
  id: string;
  email: string;
  roleId: string;
  roleName: string;
  invitedByName: string | null;
  lastSentAt: string;
  expiresAt: string;
  expired: boolean;
};

export type WorkspaceInvitationPreview = {
  workspaceName: string;
  roleName: string;
  invitedByName: string | null;
  email: string;
  expiresAt: string;
};

function getExpiryDate(): Date {
  const date = new Date();
  date.setDate(date.getDate() + INVITATION_EXPIRY_DAYS);
  return date;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

async function toListItem(
  invitation: WorkspaceInvitationRecord,
): Promise<WorkspaceInvitationListItem> {
  const [role, inviter] = await Promise.all([
    findRoleByIdInWorkspace(invitation.roleId, invitation.workspaceId),
    findUserById(invitation.invitedBy),
  ]);

  return {
    id: invitation.id,
    email: invitation.email,
    roleId: invitation.roleId,
    roleName: role?.name ?? "Unknown",
    invitedByName: inviter?.name ?? inviter?.email ?? null,
    lastSentAt: invitation.lastSentAt.toISOString(),
    expiresAt: invitation.expiresAt.toISOString(),
    expired: invitation.expiresAt < new Date(),
  };
}

export async function listPendingWorkspaceInvitations(
  workspaceId: string,
): Promise<WorkspaceInvitationListItem[]> {
  const invitations = await findPendingWorkspaceInvitations(workspaceId);
  return Promise.all(invitations.map(toListItem));
}

/**
 * The only way to add someone to a workspace: email them an invitation. No
 * membership exists until they accept it, and the response is the same whether
 * or not the email belongs to a registered account.
 */
export async function inviteToWorkspace(input: {
  workspaceId: string;
  actorId: string;
  data: CreateWorkspaceInvitationInput;
}): Promise<WorkspaceInvitationListItem> {
  await assertRoleBelongsToWorkspace(input.workspaceId, input.data.roleId);

  const email = input.data.email.toLowerCase().trim();
  const workspace = await findWorkspaceById(input.workspaceId);
  if (!workspace) {
    throw new AppError("WORKSPACE_NOT_FOUND", "Workspace not found.");
  }

  // Only reveals what the admin can already see in the member list.
  const existingUser = await findUserByEmail(email);
  const existingMembership = existingUser
    ? await findMembership(existingUser.id, input.workspaceId)
    : null;
  if (existingMembership && existingMembership.status !== "removed") {
    throw new AppError("CONFLICT", "This person is already a member of this workspace.");
  }

  const { raw: token, hash: tokenHash } = generateInvitationToken();
  const invitation = await upsertPendingWorkspaceInvitation({
    workspaceId: input.workspaceId,
    email,
    roleId: input.data.roleId,
    tokenHash,
    expiresAt: getExpiryDate(),
    invitedBy: input.actorId,
  });

  const [inviter, role] = await Promise.all([
    findUserById(input.actorId),
    findRoleByIdInWorkspace(input.data.roleId, input.workspaceId),
  ]);
  const inviterName = inviter?.name ?? inviter?.email ?? "A team member";
  const acceptUrl = `${getEnv().NEXT_PUBLIC_APP_URL}/invitations/workspace?token=${token}`;

  const sendResult = await sendCampaignEmail({
    to: email,
    subject: `${inviterName} invited you to join ${workspace.name} on EvoHome CRM`,
    html: buildInvitationEmailHtml({
      inviterName,
      workspaceName: workspace.name,
      roleName: role?.name ?? "Member",
      acceptUrl,
      expiresAt: invitation.expiresAt,
    }),
    text: buildInvitationEmailText({
      inviterName,
      workspaceName: workspace.name,
      roleName: role?.name ?? "Member",
      acceptUrl,
      expiresAt: invitation.expiresAt,
    }),
    fromName: workspace.name,
  });

  if (!sendResult.success) {
    await closePendingWorkspaceInvitation({
      workspaceId: input.workspaceId,
      invitationId: invitation.id,
      status: "revoked",
      actorId: input.actorId,
    });
    throw new AppError(
      "INTERNAL_ERROR",
      "We couldn't send the invitation email. Please try again.",
      { expose: true },
    );
  }

  await createAuditLog({
    workspaceId: input.workspaceId,
    actorId: input.actorId,
    action: "workspace_invitation.sent",
    entityType: "workspace_invitation",
    entityId: invitation.id,
    after: { email, roleId: input.data.roleId },
  });

  return toListItem(invitation);
}

export async function revokeWorkspaceInvitation(input: {
  workspaceId: string;
  invitationId: string;
  actorId: string;
}): Promise<void> {
  const revoked = await closePendingWorkspaceInvitation({
    workspaceId: input.workspaceId,
    invitationId: input.invitationId,
    status: "revoked",
    actorId: input.actorId,
  });

  if (!revoked) {
    throw new AppError("NOT_FOUND", "Pending invitation not found.");
  }

  await createAuditLog({
    workspaceId: input.workspaceId,
    actorId: input.actorId,
    action: "workspace_invitation.revoked",
    entityType: "workspace_invitation",
    entityId: revoked.id,
    after: { email: revoked.email },
  });
}

/**
 * Proof of consent: the emailed token, presented by a signed-in user whose
 * account email is the invited email.
 */
async function loadInvitationForRecipient(input: {
  token: string;
  userEmail: string;
}): Promise<WorkspaceInvitationRecord> {
  const invitation = await findWorkspaceInvitationByTokenHash(
    hashInvitationToken(input.token),
  );

  if (!invitation) {
    throw new AppError("NOT_FOUND", "Invitation not found or already used.");
  }

  if (invitation.email !== input.userEmail.toLowerCase().trim()) {
    throw new AppError(
      "PERMISSION_DENIED",
      "This invitation was sent to a different email address. Sign in with the invited email.",
    );
  }

  if (invitation.status !== "pending") {
    throw new AppError("CONFLICT", `This invitation has already been ${invitation.status}.`);
  }

  if (invitation.expiresAt < new Date()) {
    throw new AppError(
      "CONFLICT",
      "This invitation has expired. Ask the workspace admin to send a new one.",
    );
  }

  return invitation;
}

export async function previewWorkspaceInvitation(input: {
  token: string;
  userEmail: string;
}): Promise<WorkspaceInvitationPreview> {
  const invitation = await loadInvitationForRecipient(input);
  const [workspace, role, inviter] = await Promise.all([
    findWorkspaceById(invitation.workspaceId),
    findRoleByIdInWorkspace(invitation.roleId, invitation.workspaceId),
    findUserById(invitation.invitedBy),
  ]);

  if (!workspace) {
    throw new AppError("NOT_FOUND", "Invitation not found or already used.");
  }

  return {
    workspaceName: workspace.name,
    roleName: role?.name ?? "Member",
    invitedByName: inviter?.name ?? inviter?.email ?? null,
    email: invitation.email,
    expiresAt: invitation.expiresAt.toISOString(),
  };
}

export async function acceptWorkspaceInvitation(input: {
  token: string;
  userId: string;
  userEmail: string;
}): Promise<{ workspaceSlug: string; workspaceName: string }> {
  const invitation = await loadInvitationForRecipient(input);
  const workspace = await findWorkspaceById(invitation.workspaceId);
  if (!workspace) {
    throw new AppError("NOT_FOUND", "Invitation not found or already used.");
  }

  const role = await findRoleByIdInWorkspace(invitation.roleId, invitation.workspaceId);
  if (!role) {
    throw new AppError(
      "CONFLICT",
      "The role on this invitation no longer exists. Ask the workspace admin to send a new one.",
    );
  }

  const membership = await findMembership(input.userId, invitation.workspaceId);
  if (membership?.status === "suspended") {
    throw new AppError(
      "FORBIDDEN",
      "Your membership in this workspace is suspended. Contact a workspace admin.",
    );
  }

  // Close the invitation first so a revoke racing this accept wins cleanly.
  const accepted = await closePendingWorkspaceInvitation({
    workspaceId: invitation.workspaceId,
    invitationId: invitation.id,
    status: "accepted",
    actorId: input.userId,
  });
  if (!accepted) {
    throw new AppError(
      "CONFLICT",
      "This invitation could not be accepted. It may have been revoked.",
    );
  }

  let membershipId = membership?.id;
  if (!membership) {
    const created = await createMembership({
      userId: input.userId,
      workspaceId: invitation.workspaceId,
      roleId: invitation.roleId,
      status: "active",
      invitedBy: invitation.invitedBy,
      joinedAt: new Date(),
    });
    membershipId = created.id;
  } else if (membership.status === "removed") {
    await reactivateMembership({
      membershipId: membership.id,
      workspaceId: invitation.workspaceId,
      roleId: invitation.roleId,
      invitedBy: invitation.invitedBy,
    });
  }

  await createAuditLog({
    workspaceId: invitation.workspaceId,
    actorId: input.userId,
    action: "workspace_invitation.accepted",
    entityType: "workspace_invitation",
    entityId: invitation.id,
    after: { membershipId, roleId: invitation.roleId },
  });

  return { workspaceSlug: workspace.slug, workspaceName: workspace.name };
}

export async function declineWorkspaceInvitation(input: {
  token: string;
  userId: string;
  userEmail: string;
}): Promise<void> {
  const invitation = await loadInvitationForRecipient(input);
  const declined = await closePendingWorkspaceInvitation({
    workspaceId: invitation.workspaceId,
    invitationId: invitation.id,
    status: "declined",
    actorId: input.userId,
  });

  if (!declined) {
    throw new AppError("CONFLICT", "This invitation is no longer pending.");
  }

  await createAuditLog({
    workspaceId: invitation.workspaceId,
    actorId: input.userId,
    action: "workspace_invitation.declined",
    entityType: "workspace_invitation",
    entityId: invitation.id,
  });
}

type InvitationEmailInput = {
  inviterName: string;
  workspaceName: string;
  roleName: string;
  acceptUrl: string;
  expiresAt: Date;
};

function formatExpiry(date: Date): string {
  return date.toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

function buildInvitationEmailHtml(input: InvitationEmailInput): string {
  return `
    <div style="font-family: sans-serif; line-height: 1.6; color: #111; max-width: 560px;">
      <p><strong>${escapeHtml(input.inviterName)}</strong> has invited you to join the <strong>${escapeHtml(input.workspaceName)}</strong> workspace on EvoHome CRM as <strong>${escapeHtml(input.roleName)}</strong>.</p>
      <p>You will only join the workspace if you accept this invitation.</p>
      <p style="margin: 24px 0;">
        <a href="${input.acceptUrl}" style="background: #2563eb; color: white; padding: 10px 24px; border-radius: 6px; text-decoration: none; font-weight: 500;">Review invitation</a>
      </p>
      <p style="font-size: 13px; color: #666;">This invitation expires on ${formatExpiry(input.expiresAt)}. If you weren't expecting it, you can ignore this email.</p>
    </div>
  `.trim();
}

function buildInvitationEmailText(input: InvitationEmailInput): string {
  return [
    `${input.inviterName} has invited you to join the ${input.workspaceName} workspace on EvoHome CRM as ${input.roleName}.`,
    "",
    "You will only join the workspace if you accept this invitation.",
    "",
    `Review the invitation: ${input.acceptUrl}`,
    "",
    `This invitation expires on ${formatExpiry(input.expiresAt)}. If you weren't expecting it, you can ignore this email.`,
  ].join("\n");
}
