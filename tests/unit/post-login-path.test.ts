import { describe, expect, it } from "vitest";

import {
  DEFAULT_POST_LOGIN_PATH,
  DEFAULT_POST_SIGNUP_PATH,
  isSameSiteCallbackPath,
  resolveAuthRedirect,
  resolvePostLoginPath,
  resolvePostSignupPath,
} from "@/lib/post-login-path";

const TAB = "\t";

describe("resolvePostLoginPath", () => {
  it("sends a normal sign-in to the home page, which opens the first workspace", () => {
    expect(DEFAULT_POST_LOGIN_PATH).toBe("/");
    expect(resolvePostLoginPath(undefined)).toBe("/");
    expect(resolvePostLoginPath(null)).toBe("/");
    expect(resolvePostLoginPath("")).toBe("/");
  });

  it("keeps a same-site invitation or workspace path, including the query string", () => {
    expect(resolvePostLoginPath("/invitations/workspace?token=abc")).toBe(
      "/invitations/workspace?token=abc",
    );
    expect(resolvePostLoginPath("/invitations/workspace?token=a%2Fb")).toBe(
      "/invitations/workspace?token=a%2Fb",
    );
    expect(resolvePostLoginPath("/w/north-agency/dashboard")).toBe(
      "/w/north-agency/dashboard",
    );
    expect(resolvePostLoginPath("/w/north-agency/dashboard?range=30d")).toBe(
      "/w/north-agency/dashboard?range=30d",
    );
    expect(resolvePostLoginPath("/w/evo-crm/dashboard#pipeline")).toBe(
      "/w/evo-crm/dashboard#pipeline",
    );
    expect(resolvePostLoginPath("/workspaces")).toBe("/workspaces");
  });

  it("rejects open-redirect callbacks and falls back to /", () => {
    const rejected = [
      "/\\evil.com",
      "/\\/evil.com",
      `/${TAB}/evil.com`,
      "//evil.com",
      "https://evil.com",
      "https://evil.com/path",
      "http://evil.com",
      "javascript:alert(1)",
      "javascript:alert(document.domain)",
      "/%5Cevil.com",
      "/%5c/evil.com",
      "/%09/evil.com",
      "/%2f/evil.com",
      "/%2F/evil.com",
      "/%252f/evil.com",
      "/.//evil.com",
      "/foo/../\\evil.com",
      " /evil.com",
      "\n/evil.com",
    ];

    for (const callbackUrl of rejected) {
      expect(isSameSiteCallbackPath(callbackUrl), callbackUrl).toBe(false);
      expect(resolvePostLoginPath(callbackUrl), callbackUrl).toBe("/");
    }
  });
});

describe("resolvePostSignupPath", () => {
  it("falls back to the workspace list", () => {
    expect(DEFAULT_POST_SIGNUP_PATH).toBe("/workspaces");
    expect(resolvePostSignupPath(undefined)).toBe("/workspaces");
    expect(resolvePostSignupPath("https://evil.com")).toBe("/workspaces");
    expect(resolvePostSignupPath("/\\evil.com")).toBe("/workspaces");
    expect(resolvePostSignupPath(`/${TAB}/evil.com`)).toBe("/workspaces");
  });

  it("keeps a same-site invitation", () => {
    expect(resolvePostSignupPath("/invitations/workspace?token=abc")).toBe(
      "/invitations/workspace?token=abc",
    );
  });
});

describe("resolveAuthRedirect", () => {
  const baseUrl = "https://crm.example";

  it("turns a same-site path into an absolute URL on the app origin", () => {
    expect(resolveAuthRedirect("/w/north-agency/dashboard?range=30d", baseUrl)).toBe(
      "https://crm.example/w/north-agency/dashboard?range=30d",
    );
    expect(resolveAuthRedirect("/login", baseUrl)).toBe("https://crm.example/login");
  });

  it("keeps an absolute URL that is already on the app origin", () => {
    expect(resolveAuthRedirect("https://crm.example/workspaces", baseUrl)).toBe(
      "https://crm.example/workspaces",
    );
  });

  it("drops off-site and bypass callbacks instead of joining them onto the origin", () => {
    expect(resolveAuthRedirect("/\\evil.com", baseUrl)).toBe(baseUrl);
    expect(resolveAuthRedirect(`/${TAB}/evil.com`, baseUrl)).toBe(baseUrl);
    expect(resolveAuthRedirect("//evil.com", baseUrl)).toBe(baseUrl);
    expect(resolveAuthRedirect("https://evil.com", baseUrl)).toBe(baseUrl);
    expect(resolveAuthRedirect("javascript:alert(1)", baseUrl)).toBe(baseUrl);
    expect(resolveAuthRedirect("/%2f/evil.com", baseUrl)).toBe(baseUrl);
  });
});
