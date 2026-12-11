import type { Metadata } from "next";

import { AppShell } from "@/components/layout/app-shell";
import { WorkspaceShellProvider } from "@/components/layout/workspace-shell-context";
import {
  isEvohomeWorkspace,
  workspaceDocumentTitle,
} from "@/lib/evohome-workspace";
import { isPlatformAdminEmail } from "@/server/auth/platform-admin";
import {
  getWorkspaceInitials,
  listActiveWorkspacesForUser,
} from "@/server/services/workspaces";
import { requireWorkspacePageAccess } from "@/server/workspaces/require-workspace-page-access";

type WorkspaceLayoutProps = {
  children: React.ReactNode;
  params: Promise<{ workspaceSlug: string }>;
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ workspaceSlug: string }>;
}): Promise<Metadata> {
  const { workspaceSlug } = await params;
  const access = await requireWorkspacePageAccess(workspaceSlug);

  return {
    title: workspaceDocumentTitle(
      isEvohomeWorkspace(access.context.workspace),
    ),
  };
}

export default async function WorkspaceLayout({
  children,
  params,
}: WorkspaceLayoutProps) {
  const { workspaceSlug } = await params;
  const access = await requireWorkspacePageAccess(workspaceSlug);
  const evohomeWorkspace = isEvohomeWorkspace(access.context.workspace);
  const workspaces = await listActiveWorkspacesForUser(access.user.id);

  return (
    <WorkspaceShellProvider
      value={{
        user: access.user,
        workspace: {
          ...access.context.workspace,
          initials: getWorkspaceInitials(access.context.workspace.name),
        },
        navigation: access.context.navigation,
        workspaces: workspaces.map((workspace) => ({
          id: workspace.id,
          name: workspace.name,
          slug: workspace.slug,
          initials: getWorkspaceInitials(workspace.name),
        })),
        permissionDenied: access.permissionDenied,
        isPlatformAdmin: isPlatformAdminEmail(access.user.email),
        isEvohomeWorkspace: evohomeWorkspace,
      }}
    >
      <AppShell>{children}</AppShell>
    </WorkspaceShellProvider>
  );
}
