import "server-only";

import { z } from "zod";

import { objectIdSchema } from "@/server/validation/common";

const membershipStatusSchema = z.enum([
  "active",
  "invited",
  "suspended",
  "removed",
]);

/** PATCH may only transition among these statuses; people join only by accepting a workspace invitation. */
const membershipUpdateStatusSchema = z.enum(["active", "suspended", "removed"]);

export const membershipListQuerySchema = z.object({
  status: membershipStatusSchema.optional(),
});

export const createWorkspaceInvitationInputSchema = z.object({
  email: z.string().trim().email().max(254),
  roleId: objectIdSchema,
});

export const updateMembershipInputSchema = z
  .object({
    roleId: objectIdSchema.optional(),
    status: membershipUpdateStatusSchema.optional(),
  })
  .refine((value) => value.roleId !== undefined || value.status !== undefined, {
    message: "At least one field must be provided.",
  });

export type CreateWorkspaceInvitationInput = z.infer<
  typeof createWorkspaceInvitationInputSchema
>;
export type UpdateMembershipInput = z.infer<typeof updateMembershipInputSchema>;
