import "dotenv/config";
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import {
  BCRYPT_MAX_UTF8_BYTES,
  defaultPasswordHasher,
  getUtf8ByteLength,
} from "../src/server/auth/password-hasher";

/**
 * Development-only administrator provisioning utility.
 * - Strictly refuses execution when NODE_ENV === "production".
 * - Contains ZERO hardcoded passwords or credentials.
 * - Never prints passwords to stdout or stderr.
 */
async function main(): Promise<void> {
  if (process.env.NODE_ENV === "production") {
    console.error(
      "REFUSED: scripts/provision-dev-admin.ts is strictly disabled in production.",
    );
    process.exit(1);
  }

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl || databaseUrl.includes("CHANGE_ME")) {
    console.error(
      "ERROR: DATABASE_URL must be configured in local .env before provisioning a dev admin.",
    );
    process.exit(1);
  }

  const rl = readline.createInterface({ input, output });
  try {
    const email = (
      process.env.DEV_ADMIN_EMAIL ?? (await rl.question("Dev Admin Email: "))
    )
      .trim()
      .toLowerCase();
    const name = (
      process.env.DEV_ADMIN_NAME ?? (await rl.question("Dev Admin Full Name: "))
    ).trim();
    const mobile = (
      process.env.DEV_ADMIN_MOBILE ?? (await rl.question("Dev Admin Mobile: "))
    ).trim();
    const password =
      process.env.DEV_ADMIN_PASSWORD ??
      (await rl.question("Dev Admin Password (min 10 chars, <= 72 UTF-8 bytes): "));

    if (!email || !email.includes("@")) {
      throw new Error("Valid email address is required.");
    }
    if (!name || name.length < 2) {
      throw new Error("Valid full name is required.");
    }
    if (!mobile || mobile.length < 10) {
      throw new Error("Valid mobile number is required.");
    }
    if (password.length < 10 || getUtf8ByteLength(password) > BCRYPT_MAX_UTF8_BYTES) {
      throw new Error(
        `Password must be at least 10 characters and at most ${BCRYPT_MAX_UTF8_BYTES} UTF-8 bytes.`,
      );
    }

    const passwordHash = await defaultPasswordHasher.hash(password);
    const pool = new Pool({ connectionString: databaseUrl });
    const adapter = new PrismaPg(pool);
    const prisma = new PrismaClient({ adapter });

    try {
      const user = await prisma.user.upsert({
        where: { email },
        create: {
          name,
          email,
          mobile,
          passwordHash,
          role: "ADMIN",
          status: "ACTIVE",
        },
        update: {
          name,
          mobile,
          passwordHash,
          role: "ADMIN",
          status: "ACTIVE",
        },
        select: { id: true, email: true, role: true, status: true },
      });

      await prisma.auditLog.create({
        data: {
          actorUserId: user.id,
          actorRole: "SYSTEM",
          action: "DEV_ADMIN_PROVISIONED",
          entityType: "User",
          entityId: user.id,
          metadataSanitized: { source: "scripts/provision-dev-admin.ts" },
        },
      });

      console.log(
        `Provisioned development ADMIN user (id=${user.id}, role=${user.role}, status=${user.status}).`,
      );
    } finally {
      await prisma.$disconnect();
      await pool.end();
    }
  } finally {
    rl.close();
  }
}

main().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : "Unexpected error";
  console.error(`Provisioning failed: ${message}`);
  process.exit(1);
});
