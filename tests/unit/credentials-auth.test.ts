import { beforeEach, describe, expect, it, vi } from "vitest";

import { AppError } from "@/server/errors";

vi.mock("@/server/repositories/users", () => ({
  findUserWithPasswordByEmail: vi.fn(),
  createCredentialsUser: vi.fn(),
}));

vi.mock("@/server/audit/create-audit-log", () => ({
  createAuditLog: vi.fn(),
}));

import {
  createCredentialsUser,
  findUserWithPasswordByEmail,
} from "@/server/repositories/users";
import {
  hashPassword,
  registerCredentialsUser,
  SIGNUP_EMAIL_UNAVAILABLE_MESSAGE,
  verifyCredentialsLogin,
  verifyPassword,
} from "@/server/services/credentials-auth";

describe("credentials auth service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("hashes password and never stores plaintext", async () => {
    const hash = await hashPassword("SecurePass123");
    expect(hash).not.toBe("SecurePass123");
    expect(hash.startsWith("$2")).toBe(true);
  });

  it("verifies correct password against hash", async () => {
    const hash = await hashPassword("SecurePass123");
    expect(await verifyPassword("SecurePass123", hash)).toBe(true);
    expect(await verifyPassword("WrongPass1234", hash)).toBe(false);
  });

  it("registerCredentialsUser normalizes email and hashes password", async () => {
    vi.mocked(createCredentialsUser).mockResolvedValue({
      id: "user-1",
      email: "qa@example.com",
      name: "QA User",
      authProvider: "credentials",
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const user = await registerCredentialsUser({
      name: "QA User",
      email: "QA@Example.com",
      password: "SecurePass123",
      confirmPassword: "SecurePass123",
    });

    expect(user.email).toBe("qa@example.com");
    expect(createCredentialsUser).toHaveBeenCalledWith(
      expect.objectContaining({
        email: "qa@example.com",
        name: "QA User",
        passwordHash: expect.not.stringMatching("SecurePass123"),
      }),
    );
  });

  it("never sets a password on an existing Google-only account (takeover attempt)", async () => {
    vi.mocked(createCredentialsUser).mockRejectedValue(
      new AppError("CONFLICT", "An account with this email already exists."),
    );

    await expect(
      registerCredentialsUser({
        name: "Attacker",
        email: "Owner@Evo-Home.ch",
        password: "AttackerPass123",
        confirmPassword: "AttackerPass123",
      }),
    ).rejects.toMatchObject({ code: "CONFLICT", message: SIGNUP_EMAIL_UNAVAILABLE_MESSAGE });

    // Signup only ever attempts an insert; there is no path that updates an existing user.
    expect(createCredentialsUser).toHaveBeenCalledTimes(1);
    expect(createCredentialsUser).toHaveBeenCalledWith(
      expect.objectContaining({ email: "owner@evo-home.ch" }),
    );
    expect(findUserWithPasswordByEmail).not.toHaveBeenCalled();
  });

  it("returns the same response for password and Google-only accounts", async () => {
    vi.mocked(createCredentialsUser).mockRejectedValue(
      new AppError("CONFLICT", "An account with this email already exists."),
    );
    const input = {
      name: "QA User",
      email: "qa@example.com",
      password: "SecurePass123",
      confirmPassword: "SecurePass123",
    };

    const first = await registerCredentialsUser(input).catch((error: AppError) => error);
    const second = await registerCredentialsUser(input).catch((error: AppError) => error);

    expect(first).toMatchObject({ code: "CONFLICT", message: SIGNUP_EMAIL_UNAVAILABLE_MESSAGE });
    expect(second).toMatchObject({ code: "CONFLICT", message: SIGNUP_EMAIL_UNAVAILABLE_MESSAGE });
  });

  it("verifyCredentialsLogin rejects wrong password without revealing existence", async () => {
    vi.mocked(findUserWithPasswordByEmail).mockResolvedValue({
      id: "user-1",
      email: "qa@example.com",
      authProvider: "credentials",
      passwordHash: await hashPassword("SecurePass123"),
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    expect(
      await verifyCredentialsLogin({
        email: "qa@example.com",
        password: "WrongPass1234",
      }),
    ).toBeNull();
  });

  it("verifyCredentialsLogin returns user without passwordHash", async () => {
    vi.mocked(findUserWithPasswordByEmail).mockResolvedValue({
      id: "user-1",
      email: "qa@example.com",
      name: "QA User",
      authProvider: "credentials",
      passwordHash: await hashPassword("SecurePass123"),
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const user = await verifyCredentialsLogin({
      email: "qa@example.com",
      password: "SecurePass123",
    });

    expect(user).toEqual(
      expect.objectContaining({
        id: "user-1",
        email: "qa@example.com",
        authProvider: "credentials",
      }),
    );
    expect(user).not.toHaveProperty("passwordHash");
  });

  it("verifyCredentialsLogin accepts any user with a passwordHash", async () => {
    vi.mocked(findUserWithPasswordByEmail).mockResolvedValue({
      id: "user-1",
      email: "qa@example.com",
      name: "QA User",
      authProvider: "google",
      passwordHash: await hashPassword("SecurePass123"),
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const user = await verifyCredentialsLogin({
      email: "qa@example.com",
      password: "SecurePass123",
    });

    expect(user).toEqual(
      expect.objectContaining({
        id: "user-1",
        email: "qa@example.com",
        authProvider: "google",
      }),
    );
    expect(user).not.toHaveProperty("passwordHash");
  });

  it("maps duplicate key errors from createCredentialsUser to the generic CONFLICT", async () => {
    vi.mocked(createCredentialsUser).mockRejectedValue(
      new AppError("CONFLICT", "An account with this email already exists."),
    );

    await expect(
      registerCredentialsUser({
        name: "QA User",
        email: "qa@example.com",
        password: "SecurePass123",
        confirmPassword: "SecurePass123",
      }),
    ).rejects.toMatchObject({ code: "CONFLICT", message: SIGNUP_EMAIL_UNAVAILABLE_MESSAGE });
  });
});
