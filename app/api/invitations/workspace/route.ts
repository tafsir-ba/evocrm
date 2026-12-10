import { z } from "zod";

import { handleRouteError, successResponse } from "@/server/api/responses";
import { requireAuth } from "@/server/auth/require-auth";
import {
  acceptWorkspaceInvitation,
  declineWorkspaceInvitation,
  previewWorkspaceInvitation,
} from "@/server/services/workspace-invitations";
import { parseRequestOrThrow } from "@/server/validation/request";

const invitationActionSchema = z.object({
  token: z.string().min(1).max(256),
  action: z.enum(["preview", "accept", "decline"]),
});

export async function POST(request: Request) {
  try {
    const session = await requireAuth();
    const body = parseRequestOrThrow(invitationActionSchema, await request.json());
    const recipient = {
      token: body.token,
      userId: session.user.id,
      userEmail: session.user.email,
    };

    if (body.action === "accept") {
      return successResponse(await acceptWorkspaceInvitation(recipient));
    }

    if (body.action === "decline") {
      await declineWorkspaceInvitation(recipient);
      return successResponse({ declined: true });
    }

    return successResponse({ invitation: await previewWorkspaceInvitation(recipient) });
  } catch (error) {
    return handleRouteError(error);
  }
}
