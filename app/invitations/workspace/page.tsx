import { Suspense } from "react";

import { WorkspaceInvitationClient } from "@/components/workspaces/workspace-invitation-client";

export const metadata = { title: "Workspace invitation — EvoHome CRM" };

export default function WorkspaceInvitationPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[var(--color-canvas)] p-4">
      <Suspense
        fallback={
          <div className="text-[13px] text-[var(--color-ink-muted)]">Loading invitation…</div>
        }
      >
        <WorkspaceInvitationClient />
      </Suspense>
    </div>
  );
}
