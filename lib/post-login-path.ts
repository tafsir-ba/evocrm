/**
 * Where sign-in continues when the user did not ask for a specific page.
 * `/` already opens the first workspace dashboard, or the workspace list
 * when the account has none. Sign-up does not use this.
 */
export const DEFAULT_POST_LOGIN_PATH = "/";

/**
 * Honour a same-site callback (an invitation, a deep link). Anything else
 * uses the home page so there is one rule for "where do I land?".
 */
export function resolvePostLoginPath(callbackUrl: string | null | undefined): string {
  if (callbackUrl && callbackUrl.startsWith("/") && !callbackUrl.startsWith("//")) {
    return callbackUrl;
  }

  return DEFAULT_POST_LOGIN_PATH;
}
