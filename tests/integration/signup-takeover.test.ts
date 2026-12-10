import { beforeAll, describe, expect, it } from "vitest";

import { POST as signup } from "@/app/api/auth/signup/route";
import { UserModel } from "@/models/user";
import { resolveGoogleSignInUserId } from "@/server/auth/google-sign-in";
import { verifyCredentialsLogin } from "@/server/services/credentials-auth";

import { createGoogleUser, getPasswordHash, signupRequest } from "./helpers";

describe("signup cannot take over an existing account", () => {
  beforeAll(async () => {
    // Production runs without autoIndex, so the unique email index may be missing.
    await UserModel.init();
    await UserModel.collection.dropIndex("email_1").catch(() => undefined);
  });

  it("refuses a Google-only email, leaves the account untouched, and Google sign-in still works", async () => {
    const owner = await createGoogleUser("owner@evo-home.test", "Evohome Owner");

    const response = await signup(
      signupRequest({
        name: "Attacker",
        email: "Owner@Evo-Home.test",
        password: "AttackerPass123",
        confirmPassword: "AttackerPass123",
      }),
    );
    const body = await response.json();

    expect(response.status).toBe(409);
    expect(body.data).toBeUndefined();
    expect(await getPasswordHash("owner@evo-home.test")).toBeUndefined();
    expect(
      await verifyCredentialsLogin({
        email: "owner@evo-home.test",
        password: "AttackerPass123",
      }),
    ).toBeNull();
    expect(await UserModel.countDocuments({ email: "owner@evo-home.test" })).toBe(1);

    const stored = await UserModel.findById(owner.id).lean();
    expect(stored?.name).toBe("Evohome Owner");
    expect(stored?.authProvider).toBe("google");

    expect(
      await resolveGoogleSignInUserId({ email: "owner@evo-home.test", name: "Evohome Owner" }),
    ).toBe(owner.id);
  });

  it("answers identically for Google-only and password accounts", async () => {
    await createGoogleUser("google-only@example.test", "Google Only");
    const created = await signup(
      signupRequest({
        name: "Password User",
        email: "password@example.test",
        password: "SecurePass123",
        confirmPassword: "SecurePass123",
      }),
    );
    expect(created.status).toBe(201);

    const attempt = (email: string) =>
      signup(
        signupRequest({
          name: "Someone",
          email,
          password: "AnotherPass123",
          confirmPassword: "AnotherPass123",
        }),
      );
    const googleResponse = await attempt("google-only@example.test");
    const passwordResponse = await attempt("password@example.test");

    expect(googleResponse.status).toBe(passwordResponse.status);
    expect(await googleResponse.json()).toEqual(await passwordResponse.json());

    expect(
      await verifyCredentialsLogin({ email: "password@example.test", password: "SecurePass123" }),
    ).not.toBeNull();
    expect(
      await verifyCredentialsLogin({ email: "password@example.test", password: "AnotherPass123" }),
    ).toBeNull();
  });

  it("still creates brand-new accounts", async () => {
    const response = await signup(
      signupRequest({
        name: "New Customer",
        email: "new.customer@example.test",
        password: "SecurePass123",
        confirmPassword: "SecurePass123",
      }),
    );

    expect(response.status).toBe(201);
    expect(
      await verifyCredentialsLogin({
        email: "new.customer@example.test",
        password: "SecurePass123",
      }),
    ).toMatchObject({ email: "new.customer@example.test", authProvider: "credentials" });
  });
});
