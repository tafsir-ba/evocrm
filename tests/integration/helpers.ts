import { UserModel } from "@/models/user";
import { upsertUserFromProvider, type UserRecord } from "@/server/repositories/users";
import { createWorkspaceForUser } from "@/server/services/workspaces";

export async function createGoogleUser(email: string, name: string): Promise<UserRecord> {
  return upsertUserFromProvider({ email, name });
}

export async function getPasswordHash(email: string): Promise<string | undefined> {
  const user = await UserModel.findOne({ email }).select("+passwordHash").lean();
  return user?.passwordHash ?? undefined;
}

export async function createWorkspace(ownerId: string, name: string) {
  return createWorkspaceForUser(ownerId, {
    name,
    type: "agency",
    timezone: "Europe/Zurich",
    defaultCurrency: "CHF",
  });
}

let ipCounter = 0;

/** Each call gets its own client IP so the signup rate limiter never interferes. */
export function signupRequest(body: Record<string, unknown>): Request {
  ipCounter += 1;
  return new Request("http://localhost/api/auth/signup", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-forwarded-for": `10.0.0.${ipCounter}`,
    },
    body: JSON.stringify(body),
  });
}
