import "server-only";

import bcrypt from "bcryptjs";

import { AppError } from "@/server/errors";
import {
  createCredentialsUser,
  findUserWithPasswordByEmail,
  type UserRecord,
} from "@/server/repositories/users";
import type { SignupInput } from "@/server/validation/auth";

const BCRYPT_SALT_ROUNDS = 12;

export const SIGNUP_EMAIL_UNAVAILABLE_MESSAGE =
  "We couldn't create an account with this email. If you already have an account, sign in with Google or your password.";

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_SALT_ROUNDS);
}

export async function verifyPassword(
  password: string,
  passwordHash: string,
): Promise<boolean> {
  return bcrypt.compare(password, passwordHash);
}

/**
 * Signup only ever inserts a new user. An existing account (password, Google,
 * or both) is never modified here: attaching a password to an existing account
 * requires proof of ownership, which anonymous signup cannot provide. The
 * unique email index is the single source of truth for "already exists", and
 * every existing-account case returns the same response.
 */
export async function registerCredentialsUser(
  input: SignupInput,
): Promise<UserRecord> {
  const email = input.email.toLowerCase().trim();
  const passwordHash = await hashPassword(input.password);

  try {
    return await createCredentialsUser({
      email,
      name: input.name.trim(),
      passwordHash,
    });
  } catch (error) {
    if (error instanceof AppError && error.code === "CONFLICT") {
      throw new AppError("CONFLICT", SIGNUP_EMAIL_UNAVAILABLE_MESSAGE);
    }

    throw error;
  }
}

export async function verifyCredentialsLogin(input: {
  email: string;
  password: string;
}): Promise<UserRecord | null> {
  const email = input.email.toLowerCase().trim();
  const user = await findUserWithPasswordByEmail(email);

  if (!user?.passwordHash) {
    return null;
  }

  const isValid = await verifyPassword(input.password, user.passwordHash);

  if (!isValid) {
    return null;
  }

  const { passwordHash: _passwordHash, ...safeUser } = user;
  return safeUser;
}
