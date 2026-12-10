import { handleRouteError, successResponse } from "@/server/api/responses";
import { revokeWorkspaceInvitation } from "@/server/services/workspace-invitations";
import { requireWorkspaceMemberApiAccess } from "@/server/workspaces/require-workspace-api-access";

type RouteContext = {
  params: Promise<{ workspaceSlug: string; invitationId: string }>;
};

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const { workspaceSlug, invitationId } = await context.params;
    const { workspace, userId } = await requireWorkspaceMemberApiAccess(
      workspaceSlug,
      "users:manage",
    );

    await revokeWorkspaceInvitation({
      workspaceId: workspace.id,
      invitationId,
      actorId: userId,
    });

    return successResponse({ revoked: true });
  } catch (error) {
    return handleRouteError(error);
  }
}
