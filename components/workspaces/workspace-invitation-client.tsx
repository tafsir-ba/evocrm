"use client";

import { signOut } from "next-auth/react";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

type InvitationPreview = {
  workspaceName: string;
  roleName: string;
  invitedByName: string | null;
  email: string;
  expiresAt: string;
};

type ViewState =
  | { kind: "loading" }
  | { kind: "ready"; invitation: InvitationPreview }
  | { kind: "accepted"; workspaceName: string; workspaceSlug: string }
  | { kind: "declined" }
  | { kind: "error"; message: string; wrongAccount: boolean };

export function WorkspaceInvitationClient() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token");
  const [view, setView] = useState<ViewState>({ kind: "loading" });
  const [submitting, setSubmitting] = useState<"accept" | "decline" | null>(null);

  const callbackPath = useMemo(
    () =>
      token
        ? `/invitations/workspace?token=${encodeURIComponent(token)}`
        : "/invitations/workspace",
    [token],
  );

  const post = useCallback(
    async (action: "preview" | "accept" | "decline") => {
      const response = await fetch("/api/invitations/workspace", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, action }),
      });
      const payload = await response.json();

      if (response.status === 401) {
        window.location.href = `/login?callbackUrl=${encodeURIComponent(callbackPath)}`;
        return null;
      }

      if (!response.ok) {
        setView({
          kind: "error",
          message: payload.error?.message ?? "This invitation could not be loaded.",
          wrongAccount: payload.error?.code === "PERMISSION_DENIED",
        });
        return null;
      }

      return payload.data;
    },
    [token, callbackPath],
  );

  useEffect(() => {
    if (!token) {
      setView({ kind: "error", message: "This invitation link is invalid.", wrongAccount: false });
      return;
    }

    void (async () => {
      try {
        const data = await post("preview");
        if (data) {
          setView({ kind: "ready", invitation: data.invitation as InvitationPreview });
        }
      } catch {
        setView({
          kind: "error",
          message: "Something went wrong. Please try again.",
          wrongAccount: false,
        });
      }
    })();
  }, [token, post]);

  async function respond(action: "accept" | "decline") {
    setSubmitting(action);
    try {
      const data = await post(action);
      if (data && action === "accept") {
        setView({
          kind: "accepted",
          workspaceName: data.workspaceName,
          workspaceSlug: data.workspaceSlug,
        });
      } else if (data) {
        setView({ kind: "declined" });
      }
    } catch {
      setView({
        kind: "error",
        message: "Something went wrong. Please try again.",
        wrongAccount: false,
      });
    } finally {
      setSubmitting(null);
    }
  }

  if (view.kind === "loading") {
    return (
      <Card className="max-w-md w-full text-center space-y-2">
        <h1 className="text-[18px] font-semibold text-[var(--color-ink)]">Workspace invitation</h1>
        <p className="text-[13px] text-[var(--color-ink-muted)]">Checking your invitation…</p>
      </Card>
    );
  }

  if (view.kind === "error") {
    return (
      <Card className="max-w-md w-full text-center space-y-4">
        <h1 className="text-[18px] font-semibold text-[var(--color-danger-fg)]">
          Invitation unavailable
        </h1>
        <p className="text-[13px] text-[var(--color-ink-muted)]">{view.message}</p>
        {view.wrongAccount ? (
          <Button
            variant="secondary"
            onClick={() =>
              void signOut({
                callbackUrl: `/login?callbackUrl=${encodeURIComponent(callbackPath)}`,
              })
            }
          >
            Sign in with the invited email
          </Button>
        ) : (
          <Button variant="secondary" onClick={() => (window.location.href = "/workspaces")}>
            Go to my workspaces
          </Button>
        )}
      </Card>
    );
  }

  if (view.kind === "accepted") {
    return (
      <Card className="max-w-md w-full text-center space-y-4">
        <h1 className="text-[18px] font-semibold text-[var(--color-ink)]">
          You joined {view.workspaceName}
        </h1>
        <p className="text-[13px] text-[var(--color-ink-muted)]">
          The workspace now appears in your workspace list.
        </p>
        <Button onClick={() => (window.location.href = `/w/${view.workspaceSlug}`)}>
          Open workspace
        </Button>
      </Card>
    );
  }

  if (view.kind === "declined") {
    return (
      <Card className="max-w-md w-full text-center space-y-4">
        <h1 className="text-[18px] font-semibold text-[var(--color-ink)]">Invitation declined</h1>
        <p className="text-[13px] text-[var(--color-ink-muted)]">
          You were not added to the workspace.
        </p>
        <Button variant="secondary" onClick={() => (window.location.href = "/workspaces")}>
          Go to my workspaces
        </Button>
      </Card>
    );
  }

  const { invitation } = view;

  return (
    <Card className="max-w-md w-full space-y-4">
      <div className="space-y-1.5 text-center">
        <h1 className="text-[18px] font-semibold text-[var(--color-ink)]">
          Join {invitation.workspaceName}?
        </h1>
        <p className="text-[13px] text-[var(--color-ink-muted)]">
          {invitation.invitedByName ?? "A workspace admin"} invited{" "}
          <span className="font-medium text-[var(--color-ink)]">{invitation.email}</span> to join as{" "}
          <span className="font-medium text-[var(--color-ink)]">{invitation.roleName}</span>.
        </p>
      </div>
      <p className="text-[12px] text-[var(--color-ink-muted)] text-center">
        Members can see and work on this workspace&apos;s data. Expires on{" "}
        {new Date(invitation.expiresAt).toLocaleDateString("en-US", {
          month: "long",
          day: "numeric",
          year: "numeric",
        })}
        .
      </p>
      <div className="flex justify-center gap-2">
        <Button
          variant="secondary"
          onClick={() => void respond("decline")}
          loading={submitting === "decline"}
          disabled={submitting !== null}
        >
          Decline
        </Button>
        <Button
          onClick={() => void respond("accept")}
          loading={submitting === "accept"}
          disabled={submitting !== null}
        >
          Accept invitation
        </Button>
      </div>
    </Card>
  );
}
