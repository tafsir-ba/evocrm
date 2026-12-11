/**
 * Evohome operator workspaces keep today's product wording.
 * Every other workspace gets neutral copy.
 *
 * There is no flag on the workspace document, and existing rows must not be
 * rewritten. The slug is immutable (settings can rename a workspace, not its
 * slug) and is the identifier already used in URLs. Only that slug decides.
 * A later workspace that reuses an Evohome name gets a suffixed slug
 * (`evo-crm-2`) and stays neutral.
 *
 * This is not a list of MongoDB ids, and the display name is not consulted.
 */
const EVOHOME_WORKSPACE_SLUGS = new Set(["evo-crm", "evohome-admin-test"]);

export function isEvohomeWorkspace(workspace: {
  slug?: string | null;
  /** Accepted so callers can pass a workspace record. Not used. */
  name?: string | null;
}): boolean {
  const slug = workspace.slug?.trim().toLowerCase() ?? "";
  return EVOHOME_WORKSPACE_SLUGS.has(slug);
}

/**
 * Browser-tab title for pages under /w/[workspaceSlug].
 * Evohome keeps the current "Page — EvoHome CRM" suffix.
 * Other workspaces use the page name alone. A neutral product name is an
 * owner decision and is not invented here.
 */
export function workspaceDocumentTitle(evohome: boolean): {
  template: string;
  default: string;
} {
  if (evohome) {
    return { template: "%s — EvoHome CRM", default: "EvoHome CRM" };
  }

  return { template: "%s", default: "Workspace" };
}
