import { beforeEach, describe, expect, it, vi } from "vitest";

import { AppError } from "@/server/errors";

vi.mock("@/server/db/mongoose", () => ({
  connectDb: vi.fn(),
}));

const mockFindOneAndUpdate = vi.fn();

vi.mock("@/models/user", () => ({
  UserModel: {
    findOneAndUpdate: (...args: unknown[]) => mockFindOneAndUpdate(...args),
    findOne: vi.fn(),
    findById: vi.fn(),
    find: vi.fn(),
  },
}));

import {
  createCredentialsUser,
  findUserById,
  findUsersByIds,
} from "@/server/repositories/users";
import { UserModel } from "@/models/user";

describe("users repository", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("maps Mongo duplicate key errors to CONFLICT", async () => {
    mockFindOneAndUpdate.mockRejectedValue({ code: 11000 });

    await expect(
      createCredentialsUser({
        email: "qa@example.com",
        name: "QA User",
        passwordHash: "$2a$12$hashedvalue",
      }),
    ).rejects.toMatchObject({
      code: "CONFLICT",
    });
  });

  it("inserts only, never modifying an existing user with the same email", async () => {
    mockFindOneAndUpdate.mockResolvedValue({
      lastErrorObject: { updatedExisting: true },
      value: { toObject: () => ({}) },
    });

    await expect(
      createCredentialsUser({
        email: "Owner@Example.com",
        name: "Attacker",
        passwordHash: "$2a$12$attackerhash",
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" });

    const [filter, update, options] = mockFindOneAndUpdate.mock.calls[0]!;
    expect(filter).toEqual({ email: "owner@example.com" });
    expect(Object.keys(update)).toEqual(["$setOnInsert"]);
    expect(options).toMatchObject({ upsert: true });
  });

  it("does not return passwordHash from createCredentialsUser", async () => {
    mockFindOneAndUpdate.mockResolvedValue({
      lastErrorObject: { updatedExisting: false },
      value: {
        toObject: () => ({
          _id: { toString: () => "user-1" },
          email: "qa@example.com",
          name: "QA User",
          authProvider: "credentials",
          passwordHash: "$2a$12$hashedvalue",
          createdAt: new Date(),
          updatedAt: new Date(),
        }),
      },
    });

    const user = await createCredentialsUser({
      email: "qa@example.com",
      name: "QA User",
      passwordHash: "$2a$12$hashedvalue",
    });

    expect(user).not.toHaveProperty("passwordHash");
    expect(user.authProvider).toBe("credentials");
  });

  it("rethrows non-duplicate errors from createCredentialsUser", async () => {
    mockFindOneAndUpdate.mockRejectedValue(
      new AppError("INTERNAL_ERROR", "Database failed.", {
        expose: false,
      }),
    );

    await expect(
      createCredentialsUser({
        email: "qa@example.com",
        name: "QA User",
        passwordHash: "$2a$12$hashedvalue",
      }),
    ).rejects.toMatchObject({
      code: "INTERNAL_ERROR",
    });
  });

  it("returns null for non-ObjectId user ids without querying the database", async () => {
    const user = await findUserById("550e8400-e29b-41d4-a716-446655440000");

    expect(user).toBeNull();
    expect(UserModel.findById).not.toHaveBeenCalled();
  });

  it("loads users in one query and ignores ids that cannot be ObjectIds", async () => {
    const validId = "507f1f77bcf86cd799439011";
    const lean = vi.fn().mockResolvedValue([
      {
        _id: { toString: () => validId },
        email: "ada@example.com",
        name: "Ada",
        authProvider: "credentials",
        createdAt: new Date("2026-11-01T00:00:00.000Z"),
        updatedAt: new Date("2026-11-01T00:00:00.000Z"),
      },
    ]);
    vi.mocked(UserModel.find).mockReturnValue({ lean } as never);

    const users = await findUsersByIds(["not-an-id", validId, validId]);

    expect(UserModel.find).toHaveBeenCalledTimes(1);
    expect(UserModel.find).toHaveBeenCalledWith({ _id: { $in: [validId] } });
    expect(users).toEqual([
      expect.objectContaining({
        id: validId,
        email: "ada@example.com",
        name: "Ada",
      }),
    ]);
  });

  it("does not query when every user id is invalid", async () => {
    const users = await findUsersByIds(["not-an-id"]);

    expect(users).toEqual([]);
    expect(UserModel.find).not.toHaveBeenCalled();
  });
});
