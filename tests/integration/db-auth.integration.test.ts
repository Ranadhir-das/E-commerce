import "dotenv/config";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaClient } from "@/generated/prisma/client";
import { assertDedicatedTestDatabaseUrl } from "@/config/env";
import { PrismaAuthRepository } from "@/server/repositories/auth.repository";
import { VersionedBcryptPasswordHasher } from "@/server/auth/password-hasher";
import { SlidingWindowRateLimiter } from "@/server/auth/rate-limiter";
import { AuthError, SessionService } from "@/server/auth/session-service";
import {
  assertAdmin,
  assertAuthenticated,
  assertResourceOwner,
} from "@/server/auth/guards";
import { hashOpaqueToken } from "@/server/auth/tokens";
import { verifyTrustedOrigin } from "@/server/auth/csrf";

/**
 * Real PostgreSQL Database-Backed Integration Suite (Gate B Finalization).
 * Strictly verifies TEST_DATABASE_URL points ONLY to local `sasa_ayurveda_test`
 * before running any TRUNCATE or write operation. Never touches `sasa_ayurveda_dev`.
 */
let hasValidTestDb = false;
let skipReason = "";
let testDbUrl = "";

try {
  const verified = assertDedicatedTestDatabaseUrl(process.env.TEST_DATABASE_URL);
  hasValidTestDb = true;
  testDbUrl = verified.toString();
} catch (err) {
  skipReason =
    err instanceof Error ? err.message : "Dedicated TEST_DATABASE_URL not configured.";
}

describe.skipIf(!hasValidTestDb)(
  `PostgreSQL Integration — Gate B Auth & Isolation (${skipReason || "sasa_ayurveda_test"})`,
  () => {
    let pool: Pool;
    let prisma: PrismaClient;
    let repo: PrismaAuthRepository;
    // Use cost 6 inside integration tests for speed while real cost 12 is benchmarked in unit tests
    const hasher = new VersionedBcryptPasswordHasher(6);

    function createService(maxRate = 5) {
      return new SessionService({
        repo,
        hasher,
        rateLimiter: new SlidingWindowRateLimiter({
          maxRequests: maxRate,
          windowMs: 60_000,
        }),
        sessionTtlDays: 7,
      });
    }

    beforeAll(async () => {
      // Double-check database identity directly inside PostgreSQL before touching any row
      pool = new Pool({ connectionString: testDbUrl, max: 5 });
      const check = await pool.query<{ db: string; role: string }>(
        "SELECT current_database() AS db, current_user AS role",
      );
      expect(check.rows[0]?.db).toBe("sasa_ayurveda_test");
      expect(check.rows[0]?.role).toBe("sasa_app_test");

      const adapter = new PrismaPg(pool);
      prisma = new PrismaClient({ adapter });
      repo = new PrismaAuthRepository(prisma);
    });

    beforeEach(async () => {
      // Safe cleanup strictly on verified sasa_ayurveda_test
      await pool.query(
        'TRUNCATE TABLE "audit_logs", "password_reset_tokens", "sessions", "users" RESTART IDENTITY CASCADE',
      );
    });

    afterAll(async () => {
      if (prisma) await prisma.$disconnect();
      if (pool) await pool.end();
    });

    it("enforces runtime role least-privilege (sasa_app_test cannot CREATE TABLE or CREATE ROLE)", async () => {
      await expect(
        pool.query("CREATE TABLE should_fail_ddl (id INT)"),
      ).rejects.toMatchObject({ code: "42501" });

      await expect(
        pool.query("CREATE ROLE should_fail_role"),
      ).rejects.toMatchObject({ code: "42501" });
    });

    it("persists users, enforces unique normalized email at app and PostgreSQL levels, and hashes passwords", async () => {
      const service = createService();
      const created = await service.registerCustomer({
        name: "Priya Deshmukh",
        email: "Priya.Test@Example.com",
        mobile: "+91 9000011111",
        password: "AyurvedaPass1",
      });

      expect(created.role).toBe("CUSTOMER");
      expect(created.email).toBe("priya.test@example.com");

      // Stored password hash in PG must be versioned bcrypt, never plaintext
      const dbRow = await prisma.user.findUniqueOrThrow({
        where: { id: created.id },
      });
      expect(dbRow.passwordHash.startsWith("v1:bcrypt:$2")).toBe(true);
      expect(dbRow.passwordHash).not.toContain("AyurvedaPass1");

      // App-level duplicate check
      await expect(
        service.registerCustomer({
          name: "Duplicate User",
          email: "PRIYA.TEST@example.com",
          mobile: "+91 9000022222",
          password: "AyurvedaPass2",
        }),
      ).rejects.toMatchObject({ statusCode: 409, code: "EMAIL_ALREADY_EXISTS" });

      // Direct PostgreSQL unique constraint check (bypassing service)
      await expect(
        prisma.user.create({
          data: {
            name: "Raw Duplicate",
            email: "priya.test@example.com",
            mobile: "9000033333",
            passwordHash: dbRow.passwordHash,
            role: "CUSTOMER",
          },
        }),
      ).rejects.toThrow();
    });

    it("persists SHA-256 hashed sessions in PostgreSQL, validates across fresh instances, and enforces expiry", async () => {
      const service1 = createService();
      await service1.registerCustomer({
        name: "Arjun Mehta",
        email: "arjun@example.com",
        mobile: "9000044444",
        password: "ArjunPassword1",
      });

      const t0 = new Date("2026-12-15T10:00:00.000Z");
      const login = await service1.loginWithPassword(
        { email: "arjun@example.com", password: "ArjunPassword1" },
        { ipAddress: "127.0.0.1", userAgent: "IntegrationTest" },
        t0,
      );

      // Raw token must NOT be persisted in PostgreSQL; only its SHA-256 hex hash
      const sessionRows = await pool.query<{ token_hash: string }>(
        'SELECT token_hash FROM "sessions" WHERE id = $1',
        [login.session.id],
      );
      expect(sessionRows.rows[0]?.token_hash).toBe(hashOpaqueToken(login.rawToken));
      expect(sessionRows.rows[0]?.token_hash).not.toBe(login.rawToken);

      // Validate from a brand-new SessionService instance backed by PostgreSQL
      const service2 = createService();
      const valid = await service2.validateSessionToken(
        login.rawToken,
        new Date("2026-12-16T10:00:00.000Z"),
      );
      expect(valid?.user.email).toBe("arjun@example.com");

      // Expired timestamp must return null
      const expired = await service2.validateSessionToken(
        login.rawToken,
        new Date("2026-12-23T10:00:00.000Z"),
      );
      expect(expired).toBeNull();
    });

    it("supports single revocation, revoke-all, and atomic PostgreSQL session rotation", async () => {
      const service = createService();
      await service.registerCustomer({
        name: "Kavita Rao",
        email: "kavita@example.com",
        mobile: "9000055555",
        password: "KavitaPassword1",
      });

      const s1 = await service.loginWithPassword({
        email: "kavita@example.com",
        password: "KavitaPassword1",
      });
      const s2 = await service.loginWithPassword({
        email: "kavita@example.com",
        password: "KavitaPassword1",
      });

      // Atomic rotation via prisma.$transaction
      const current1 = await service.validateSessionToken(s1.rawToken);
      expect(current1).not.toBeNull();
      const rotated = await service.rotateSession(current1!, {
        ipAddress: "127.0.0.1",
        userAgent: "RotatedClient",
      });

      expect(await service.validateSessionToken(s1.rawToken)).toBeNull();
      expect(await service.validateSessionToken(rotated.rawToken)).not.toBeNull();

      // Single revocation
      expect(await service.revokeSession(rotated.session.id)).toBe(true);
      expect(await service.validateSessionToken(rotated.rawToken)).toBeNull();
      expect(await service.validateSessionToken(s2.rawToken)).not.toBeNull();

      // Revoke all remaining user sessions
      const revoked = await service.revokeAllUserSessions(s2.user.id);
      expect(revoked).toBe(1);
      expect(await service.validateSessionToken(s2.rawToken)).toBeNull();
    });

    it("immediately blocks suspended users on login AND invalidates existing sessions", async () => {
      const service = createService();
      const user = await service.registerCustomer({
        name: "Suspended Candidate",
        email: "suspend.me@example.com",
        mobile: "9000066666",
        password: "ValidPassword1",
      });

      const login = await service.loginWithPassword({
        email: "suspend.me@example.com",
        password: "ValidPassword1",
      });
      expect(await service.validateSessionToken(login.rawToken)).not.toBeNull();

      await prisma.user.update({
        where: { id: user.id },
        data: { status: "SUSPENDED" },
      });

      // Existing session immediately invalidated
      expect(await service.validateSessionToken(login.rawToken)).toBeNull();

      // Fresh login rejected with 403 ACCOUNT_SUSPENDED
      await expect(
        service.loginWithPassword({
          email: "suspend.me@example.com",
          password: "ValidPassword1",
        }),
      ).rejects.toMatchObject({ statusCode: 403, code: "ACCOUNT_SUSPENDED" });
    });

    it("enforces CUSTOMER vs ADMIN RBAC, resource ownership, login rate limiting, and CSRF rejection", async () => {
      const service = createService(2);
      const customer = await service.registerCustomer({
        name: "Customer One",
        email: "cust1@example.com",
        mobile: "9000077777",
        password: "CustomerPass1",
      });

      const adminHash = await hasher.hash("AdminPass123");
      await repo.createUser({
        name: "Admin One",
        email: "admin1@example.com",
        mobile: "9000088888",
        passwordHash: adminHash,
        role: "ADMIN",
      });

      const custLogin = await service.loginWithPassword({
        email: "cust1@example.com",
        password: "CustomerPass1",
      });
      const adminLogin = await service.loginWithPassword({
        email: "admin1@example.com",
        password: "AdminPass123",
      });

      const custSession = await service.validateSessionToken(custLogin.rawToken);
      const adminSession = await service.validateSessionToken(adminLogin.rawToken);

      expect(() => assertAuthenticated(null)).toThrow(AuthError);
      expect(() => assertAdmin(custSession)).toThrow(
        expect.objectContaining({ statusCode: 403, code: "FORBIDDEN" }),
      );
      expect(assertAdmin(adminSession).user.role).toBe("ADMIN");

      expect(assertResourceOwner(custSession, customer.id).user.id).toBe(customer.id);
      expect(() => assertResourceOwner(custSession, adminLogin.user.id)).toThrow(
        expect.objectContaining({ statusCode: 403, code: "FORBIDDEN" }),
      );

      // Login rate limit enforcement against real DB lookups
      const t0 = new Date();
      for (let i = 0; i < 2; i += 1) {
        await expect(
          service.loginWithPassword(
            { email: "cust1@example.com", password: "WrongPassword9" },
            { ipAddress: "127.0.0.1" },
            t0,
          ),
        ).rejects.toMatchObject({ statusCode: 401, code: "INVALID_CREDENTIALS" });
      }
      await expect(
        service.loginWithPassword(
          { email: "cust1@example.com", password: "WrongPassword9" },
          { ipAddress: "127.0.0.1" },
          t0,
        ),
      ).rejects.toMatchObject({ statusCode: 429, code: "RATE_LIMITED" });

      // CSRF verification
      expect(
        verifyTrustedOrigin(
          {
            method: "POST",
            headers: new Headers({ origin: "https://untrusted.invalid" }),
          },
          "http://127.0.0.1:3000",
        ).allowed,
      ).toBe(false);
    });

    it("preserves session integrity under concurrent logins and concurrent rotations", async () => {
      const service = createService(20);
      await service.registerCustomer({
        name: "Concurrent User",
        email: "concurrent@example.com",
        mobile: "9000099999",
        password: "ConcurrentPass1",
      });

      // 5 parallel logins for the same user must each yield distinct valid sessions
      const logins = await Promise.all(
        Array.from({ length: 5 }, (_, idx) =>
          service.loginWithPassword(
            { email: "concurrent@example.com", password: "ConcurrentPass1" },
            { ipAddress: `127.0.0.${idx + 1}`, userAgent: `Worker-${idx}` },
          ),
        ),
      );

      const distinctTokens = new Set(logins.map((l) => l.rawToken));
      expect(distinctTokens.size).toBe(5);

      const sessions = await Promise.all(
        logins.map((l) => service.validateSessionToken(l.rawToken)),
      );
      expect(sessions.every((s) => s !== null)).toBe(true);

      // Concurrent rotations across all 5 sessions
      const rotated = await Promise.all(
        sessions.map((s) => service.rotateSession(s!)),
      );

      // All 5 old tokens must be invalid; all 5 new tokens must be valid
      const oldChecks = await Promise.all(
        logins.map((l) => service.validateSessionToken(l.rawToken)),
      );
      const newChecks = await Promise.all(
        rotated.map((r) => service.validateSessionToken(r.rawToken)),
      );
      expect(oldChecks.every((c) => c === null)).toBe(true);
      expect(newChecks.every((c) => c !== null)).toBe(true);
    });

    it("verifies dev-only admin provisioning script refuses production and provisions ADMIN + audit log in test DB", async () => {
      const tsxCli = path.resolve(
        process.cwd(),
        "node_modules",
        "tsx",
        "dist",
        "cli.mjs",
      );
      const scriptPath = path.resolve(
        process.cwd(),
        "scripts",
        "provision-dev-admin.ts",
      );

      // 1. Must refuse NODE_ENV=production immediately
      let prodRefused = false;
      try {
        execFileSync(
          process.execPath,
          [tsxCli, "--conditions=react-server", scriptPath],
          {
            env: { ...process.env, NODE_ENV: "production", DATABASE_URL: testDbUrl },
            stdio: "pipe",
          },
        );
      } catch (err) {
        const stderr =
          err && typeof err === "object" && "stderr" in err
            ? String((err as { stderr?: Buffer }).stderr ?? "")
            : "";
        prodRefused = stderr.includes("REFUSED");
      }
      expect(prodRefused).toBe(true);

      // 2. Provisions ADMIN user cleanly against sasa_ayurveda_test without echoing password
      const tempAdminPass = "TempAdminTest#2026";
      const stdout = execFileSync(
        process.execPath,
        [tsxCli, "--conditions=react-server", scriptPath],
        {
          env: {
            ...process.env,
            NODE_ENV: "development",
            DATABASE_URL: testDbUrl,
            DEV_ADMIN_EMAIL: "devadmin.test@sasaayurveda.local",
            DEV_ADMIN_NAME: "Local Test Admin",
            DEV_ADMIN_MOBILE: "+91 9000000001",
            DEV_ADMIN_PASSWORD: tempAdminPass,
          },
          stdio: "pipe",
        },
      ).toString("utf8");

      expect(stdout).toContain("Provisioned development ADMIN user");
      expect(stdout).not.toContain(tempAdminPass);

      const adminRow = await prisma.user.findUniqueOrThrow({
        where: { email: "devadmin.test@sasaayurveda.local" },
      });
      expect(adminRow.role).toBe("ADMIN");
      expect(adminRow.status).toBe("ACTIVE");

      const audits = await prisma.auditLog.findMany({
        where: { action: "DEV_ADMIN_PROVISIONED", entityId: adminRow.id },
      });
      expect(audits.length).toBe(1);
    });
  },
);
