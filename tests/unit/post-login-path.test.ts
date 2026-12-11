import { describe, expect, it } from "vitest";

import {
  DEFAULT_POST_LOGIN_PATH,
  resolvePostLoginPath,
} from "@/lib/post-login-path";

describe("resolvePostLoginPath", () => {
  it("sends a normal sign-in to the home page, which opens the first workspace", () => {
    expect(DEFAULT_POST_LOGIN_PATH).toBe("/");
    expect(resolvePostLoginPath(undefined)).toBe("/");
    expect(resolvePostLoginPath(null)).toBe("/");
    expect(resolvePostLoginPath("")).toBe("/");
  });

  it("keeps an explicit same-site callback, including an invitation", () => {
    expect(resolvePostLoginPath("/invitations/workspace?token=abc")).toBe(
      "/invitations/workspace?token=abc",
    );
    expect(resolvePostLoginPath("/w/north-agency/dashboard")).toBe(
      "/w/north-agency/dashboard",
    );
    expect(resolvePostLoginPath("/workspaces")).toBe("/workspaces");
  });

  it("ignores an off-site callback", () => {
    expect(resolvePostLoginPath("//evil.example")).toBe("/");
    expect(resolvePostLoginPath("https://evil.example")).toBe("/");
  });
});