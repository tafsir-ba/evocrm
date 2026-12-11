import {
  handleRouteError,
  successResponse,
} from "@/server/api/responses";
import { isImportEntityType } from "@/lib/imports";
import { AppError } from "@/server/errors";
import { getImportEntityConfig } from "@/server/imports/get-entity-config";
import { createImportJobForWorkspace } from "@/server/services/imports";
import { requireWorkspaceApiAccess } from "@/server/workspaces/require-workspace-api-access";

type RouteContext = {
  params: Promise<{ workspaceSlug: string }>;
};

function isMultipartForm(request: Request): boolean {
  const contentType = request.headers.get("content-type") ?? "";
  return contentType.toLowerCase().includes("multipart/form-data");
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const { workspaceSlug } = await context.params;
    // Membership and an import permission are checked before the body is read.
    // The entity-specific permission is checked again once the form is parsed.
    await requireWorkspaceApiAccess(workspaceSlug, ["lead:create", "property:create"]);

    if (!isMultipartForm(request)) {
      throw new AppError(
        "VALIDATION_ERROR",
        "Import upload must be sent as multipart form data.",
      );
    }

    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      throw new AppError(
        "VALIDATION_ERROR",
        "Import upload could not be read as multipart form data.",
      );
    }

    const entityTypeValue = String(formData.get("entityType") ?? "");
    const file = formData.get("file");

    if (!isImportEntityType(entityTypeValue)) {
      throw new AppError("VALIDATION_ERROR", "A valid entity type is required.");
    }

    const entityConfig = getImportEntityConfig(entityTypeValue);
    const { userId, workspace } = await requireWorkspaceApiAccess(
      workspaceSlug,
      entityConfig.requiredPermission,
    );

    if (!(file instanceof File)) {
      throw new AppError("VALIDATION_ERROR", "A file is required.");
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const result = await createImportJobForWorkspace({
      workspaceId: workspace.id,
      actorId: userId,
      entityType: entityTypeValue,
      fileName: file.name,
      fileSize: file.size,
      mimeType: file.type || "application/octet-stream",
      fileData: buffer,
    });

    return successResponse(result, { status: 201 });
  } catch (error) {
    return handleRouteError(error);
  }
}
