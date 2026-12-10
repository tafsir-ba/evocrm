import { handleRouteError, successResponse } from "@/server/api/responses";
import { hasPermission } from "@/server/permissions/permissions";
import { validateSearchParams } from "@/server/validation/request";
import { membershipListQuerySchema } from "@/server/validation/memberships";
import { listMembershipsForWorkspace } from "@/server/services/memberships";
import { requireWorkspaceMemberApiAccess } from "@/server/workspaces/require-workspace-api-access";

type RouteContext = {
  params: Promise<{ workspaceSlug: string }>;
};

export async function GET(request: Request, context: RouteContext) {
  try {
    const { workspaceSlug } = await context.params;
    const { workspace, permissions } = await requireWorkspaceMemberApiAccess(
      workspaceSlug,
      "settings:read",
    );

    const canManage = hasPermission(permissions, "users:manage");

    const url = new URL(request.url);
    const queryResult = validateSearchParams(
      membershipListQuerySchema,
      url.searchParams,
    );

    if (!queryResult.success) {
      throw queryResult.error;
    }

    const memberships = await listMembershipsForWorkspace(workspace.id, {
      status: queryResult.data.status,
    });

    return successResponse({ memberships, canManage });
  } catch (error) {
    return handleRouteError(error);
  }
}
