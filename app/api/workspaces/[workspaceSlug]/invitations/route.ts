import { handleRouteError, successResponse } from "@/server/api/responses";
import { parseRequestOrThrow } from "@/server/validation/request";
import { createWorkspaceInvitationInputSchema } from "@/server/validation/memberships";
import {
  inviteToWorkspace,
  listPendingWorkspaceInvitations,
} from "@/server/services/workspace-invitations";
import { requireWorkspaceMemberApiAccess } from "@/server/workspaces/require-workspace-api-access";

type RouteContext = {
  params: Promise<{ workspaceSlug: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  try {
    const { workspaceSlug } = await context.params;
    const { workspace } = await requireWorkspaceMemberApiAccess(
      workspaceSlug,
      "users:manage",
    );

    const invitations = await listPendingWorkspaceInvitations(workspace.id);

    return successResponse({ invitations });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const { workspaceSlug } = await context.params;
    const { workspace, userId } = await requireWorkspaceMemberApiAccess(
      workspaceSlug,
      "users:manage",
    );

    const body = parseRequestOrThrow(
      createWorkspaceInvitationInputSchema,
      await request.json(),
    );

    const invitation = await inviteToWorkspace({
      workspaceId: workspace.id,
      actorId: userId,
      data: body,
    });

    return successResponse({ invitation }, { status: 201 });
  } catch (error) {
    return handleRouteError(error);
  }
}
