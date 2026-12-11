/**
 * Where sign-in continues when the user did not ask for a specific page.
 * `/` already opens the first workspace dashboard, or the workspace list
 * when the account has none.
 */
export const DEFAULT_POST_LOGIN_PATH = "/";

/** Where sign-up continues when there is no safe callback. */
export const DEFAULT_POST_SIGNUP_PATH = "/workspaces";

/**
 * Fixed origin used only to ask the URL parser whether a callback stays a
 * path. It is not a host we navigate to.
 */
const CALLBACK_PARSE_ORIGIN = "https://evocrm.invalid";

const CONTROL_CHARS = /[\u0000-\u001F\u007F]/;

function hasControlChar(value: string): boolean {
  return CONTROL_CHARS.test(value);
}

/**
 * A callback may be used only when it is a same-site path.
 * Backslash and control characters are rejected before parsing, because
 * browsers treat `\` as `/` and ignore tabs, turning `/\evil.com` into
 * `https://evil.com/`. Percent-encoded forms are decoded and checked again.
 */
export function isSameSiteCallbackPath(
  value: string | null | undefined,
): value is string {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return false;
  if (value.includes("\\") || hasControlChar(value)) return false;

  let parsed: URL;
  try {
    parsed = new URL(value, CALLBACK_PARSE_ORIGIN);
  } catch {
    return false;
  }

  if (parsed.origin !== CALLBACK_PARSE_ORIGIN) return false;
  if (!isSafePathname(parsed.pathname)) return false;

  let decodedPath = parsed.pathname;
  for (let pass = 0; pass < 3; pass += 1) {
    let next: string;
    try {
      next = decodeURIComponent(decodedPath);
    } catch {
      return false;
    }
    if (next === decodedPath) break;
    decodedPath = next;
    if (!isSafePathname(decodedPath)) return false;
  }

  try {
    const again = new URL(decodedPath, CALLBACK_PARSE_ORIGIN);
    if (again.origin !== CALLBACK_PARSE_ORIGIN) return false;
    if (!isSafePathname(again.pathname)) return false;
  } catch {
    return false;
  }

  return true;
}

function isSafePathname(pathname: string): boolean {
  return (
    pathname.startsWith("/") &&
    !pathname.startsWith("//") &&
    !pathname.includes("\\") &&
    !pathname.includes("//") &&
    !hasControlChar(pathname)
  );
}

/**
 * Honour a same-site callback, including its query string. Anything else
 * uses `fallback` (`/` after sign-in, `/workspaces` after sign-up).
 */
export function resolveAuthCallbackPath(
  callbackUrl: string | null | undefined,
  fallback: string,
): string {
  if (isSameSiteCallbackPath(callbackUrl)) {
    return callbackUrl;
  }

  return fallback;
}

export function resolvePostLoginPath(callbackUrl: string | null | undefined): string {
  return resolveAuthCallbackPath(callbackUrl, DEFAULT_POST_LOGIN_PATH);
}

export function resolvePostSignupPath(callbackUrl: string | null | undefined): string {
  return resolveAuthCallbackPath(callbackUrl, DEFAULT_POST_SIGNUP_PATH);
}

/**
 * Auth.js `redirect` callback. Returns an absolute URL on `baseUrl` when the
 * callback is a same-site path, and `baseUrl` otherwise. Auth.js does not
 * know whether the flow is sign-in or sign-up; the pages pass an already
 * resolved path, so sign-up still lands on `/workspaces`.
 */
export function resolveAuthRedirect(url: string, baseUrl: string): string {
  if (isSameSiteCallbackPath(url)) {
    return new URL(url, baseUrl).href;
  }

  try {
    const absolute = new URL(url);
    const path = `${absolute.pathname}${absolute.search}${absolute.hash}`;
    if (absolute.origin === baseUrl && isSameSiteCallbackPath(path)) {
      return absolute.href;
    }
  } catch {
    // Relative or unparsable values fall through to the site origin.
  }

  return baseUrl;
}
