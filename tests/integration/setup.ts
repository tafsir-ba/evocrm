import { randomBytes } from "node:crypto";

import mongoose from "mongoose";
import { afterAll, beforeAll, vi } from "vitest";

vi.mock("server-only", () => ({}));

const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]"]);

function localTestDatabaseUri(): string {
  const raw = process.env.MONGODB_URI?.trim() || "mongodb://127.0.0.1:27017";
  const url = new URL(raw);

  if (url.protocol !== "mongodb:" || !LOCAL_HOSTS.has(url.hostname)) {
    throw new Error(
      `Integration tests only run against a local MongoDB (got host "${url.hostname}").`,
    );
  }

  url.pathname = `/evocrm_integration_${randomBytes(4).toString("hex")}`;
  return url.toString();
}

process.env.MONGODB_URI = localTestDatabaseUri();
process.env.NEXT_PUBLIC_APP_URL = "http://localhost:3000";
delete process.env.MONGO_URL;
delete process.env.RESEND_API_KEY;
delete process.env.HUBSPOT_ACCESS_TOKEN;
delete process.env.DIGITALOCEAN_SPACES_KEY;
delete process.env.DIGITALOCEAN_SPACES_SECRET;

beforeAll(async () => {
  const { connectDb } = await import("@/server/db/mongoose");
  await connectDb();
});

afterAll(async () => {
  if (mongoose.connection.readyState === 1) {
    await mongoose.connection.dropDatabase();
  }
  const { disconnectDbForTests } = await import("@/server/db/mongoose");
  await disconnectDbForTests();
});
