/**
 * Evohome operator workspaces keep today's product wording.
 * Every other workspace gets neutral copy.
 *
 * There is no flag on the workspace document, and existing rows must not be
 * rewritten. The slug is immutable (settings can rename a workspace, not its
 * slug) and is the identifier already used in URLs. The current names are
 * checked as well so a slug that picked up a uniqueness suffix still matches
 * the two operator workspaces named here.
 *
 * This is not a list of MongoDB ids.
 */
const EVOHOME_WORKSPACE_SLUGS = new Set(["evo-crm", "evohome-admin-test"]);

const EVOHOME_WORKSPACE_NAMES = new Set(["evo crm", "evohome admin test"]);

export function isEvohomeWorkspace(workspace: {
  slug?: string | null;
  name?: string | null;
}): boolean {
  const slug = workspace.slug?.trim().toLowerCase() ?? "";
  const name = workspace.name?.trim().toLowerCase() ?? "";
  return EVOHOME_WORKSPACE_SLUGS.has(slug) || EVOHOME_WORKSPACE_NAMES.has(name);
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
