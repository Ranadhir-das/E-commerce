import "server-only";
import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { getServerEnv } from "@/config/env";

const globalForPrisma = globalThis as unknown as {
  sasaPrisma?: PrismaClient;
  sasaPgPool?: Pool;
};

export function isDatabaseConfigured(): boolean {
  const url = getServerEnv().DATABASE_URL;
  return Boolean(url && !url.includes("CHANGE_ME"));
}

export function getPrismaClient(): PrismaClient {
  if (globalForPrisma.sasaPrisma) {
    return globalForPrisma.sasaPrisma;
  }

  const env = getServerEnv();
  const connectionString = env.DATABASE_URL;
  if (!connectionString || connectionString.includes("CHANGE_ME")) {
    throw new Error(
      "DATABASE_URL is not configured with valid local/environment credentials.",
    );
  }

  const pool =
    globalForPrisma.sasaPgPool ??
    new Pool({
      connectionString,
      max: env.NODE_ENV === "production" ? 10 : 5,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
    });

  const adapter = new PrismaPg(pool);
  const client = new PrismaClient({ adapter });

  if (env.NODE_ENV !== "production") {
    globalForPrisma.sasaPgPool = pool;
    globalForPrisma.sasaPrisma = client;
  }

  return client;
}

export interface DatabaseHealthResult {
  configured: boolean;
  connected: boolean;
  status: "connected" | "not_configured" | "unreachable";
}

export async function checkDatabaseHealth(): Promise<DatabaseHealthResult> {
  if (!isDatabaseConfigured()) {
    return {
      configured: false,
      connected: false,
      status: "not_configured",
    };
  }

  try {
    const prisma = getPrismaClient();
    await prisma.$queryRaw`SELECT 1`;
    return {
      configured: true,
      connected: true,
      status: "connected",
    };
  } catch {
    return {
      configured: true,
      connected: false,
      status: "unreachable",
    };
  }
}
