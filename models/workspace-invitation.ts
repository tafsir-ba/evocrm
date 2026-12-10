import mongoose, { type InferSchemaType, Schema } from "mongoose";

const WORKSPACE_INVITATION_STATUSES = [
  "pending",
  "accepted",
  "declined",
  "revoked",
] as const;

const workspaceInvitationSchema = new Schema(
  {
    workspaceId: { type: Schema.Types.ObjectId, ref: "Workspace", required: true },
    email: { type: String, required: true, trim: true, lowercase: true },
    roleId: { type: Schema.Types.ObjectId, ref: "Role", required: true },
    status: {
      type: String,
      enum: WORKSPACE_INVITATION_STATUSES,
      required: true,
      default: "pending",
    },
    tokenHash: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    invitedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    lastSentAt: { type: Date, required: true },
    respondedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    respondedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

workspaceInvitationSchema.index({ tokenHash: 1 }, { unique: true });
workspaceInvitationSchema.index({ workspaceId: 1, status: 1, email: 1 });

export type WorkspaceInvitationStatus = (typeof WORKSPACE_INVITATION_STATUSES)[number];

export type WorkspaceInvitationDocument = InferSchemaType<typeof workspaceInvitationSchema> & {
  _id: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
};

export const WorkspaceInvitationModel =
  (mongoose.models.WorkspaceInvitation as mongoose.Model<WorkspaceInvitationDocument>) ??
  mongoose.model<WorkspaceInvitationDocument>("WorkspaceInvitation", workspaceInvitationSchema);
