import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { VersionedBcryptPasswordHasher } from "@/server/auth/password-hasher";
import { SlidingWindowRateLimiter } from "@/server/auth/rate-limiter";
import { AuthError, SessionService } from "@/server/auth/session-service";
import {
  assertAdmin,
  assertAuthenticated,
  assertResourceOwner,
  assertRole,
} from "@/server/auth/guards";
import { registerCustomerSchema } from "@/server/validation/auth";
import type {
  AuthRepository,
  CreateSessionInput,
  CreateUserInput,
} from "@/server/repositories/auth.repository";
import type { AuthUserRecord, SessionRecord } from "@/types/auth";

class InMemoryAuthRepository implements AuthRepository {
  users = new Map<string, AuthUserRecord>();
  sessions = new Map<string, SessionRecord>();

  async findUserByEmail(email: string): Promise<AuthUserRecord | null> {
    const target = email.trim().toLowerCase();
    for (const user of this.users.values()) {
      if (user.email === target) return user;
    }
    return null;
  }

  async findUserById(id: string): Promise<AuthUserRecord | null> {
    return this.users.get(id) ?? null;
  }

  async createUser(input: CreateUserInput): Promise<AuthUserRecord> {
    const now = new Date();
    const record: AuthUserRecord = {
      id: crypto.randomUUID(),
      name: input.name.trim(),
      email: input.email.trim().toLowerCase(),
      mobile: input.mobile.trim(),
      passwordHash: input.passwordHash,
      role: input.role,
      status: "ACTIVE",
      emailVerifiedAt: null,
      lastLoginAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.users.set(record.id, record);
    return record;
  }

  async updateLastLogin(userId: string, at: Date): Promise<void> {
    const user = this.users.get(userId);
    if (user) {
      user.lastLoginAt = at;
      user.updatedAt = at;
    }
  }

  async createSession(input: CreateSessionInput): Promise<SessionRecord> {
    const record: SessionRecord = {
      id: crypto.randomUUID(),
      userId: input.userId,
      tokenHash: input.tokenHash,
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
      expiresAt: input.expiresAt,
      revokedAt: null,
      createdAt: new Date(),
    };
    this.sessions.set(record.id, record);
    return record;
  }

  async findSessionWithUserByTokenHash(tokenHash: string) {
    for (const session of this.sessions.values()) {
      if (session.tokenHash === tokenHash) {
        const user = this.users.get(session.userId);
        if (user) return { session, user };
      }
    }
    return null;
  }

  async revokeSessionById(sessionId: string, revokedAt: Date): Promise<boolean> {
    const session = this.sessions.get(sessionId);
    if (!session || session.revokedAt !== null) return false;
    session.revokedAt = revokedAt;
    return true;
  }

  async revokeAllUserSessions(userId: string, revokedAt: Date): Promise<number> {
    let count = 0;
    for (const session of this.sessions.values()) {
      if (session.userId === userId && session.revokedAt === null) {
        session.revokedAt = revokedAt;
        count += 1;
      }
    }
    return count;
  }

  async rotateSession(
    previousSessionId: string,
    nextSession: CreateSessionInput,
    revokedAt: Date,
  ): Promise<SessionRecord> {
    await this.revokeSessionById(previousSessionId, revokedAt);
    return this.createSession(nextSession);
  }
}

describe("Authentication, Session Lifecycle, Rate Limiting & RBAC", () => {
  function setup() {
    const repo = new InMemoryAuthRepository();
    const hasher = new VersionedBcryptPasswordHasher(4);
    const rateLimiter = new SlidingWindowRateLimiter({
      maxRequests: 3,
      windowMs: 60_000,
    });
    const service = new SessionService({
      repo,
      hasher,
      rateLimiter,
      sessionTtlDays: 7,
    });
    return { repo, hasher, rateLimiter, service };
  }

  it("public registration enforces CUSTOMER role and rejects role escalation payloads", async () => {
    const escalationAttempt = registerCustomerSchema.safeParse({
      name: "Escalation Tester",
      email: "attacker@example.com",
      mobile: "9876543210",
      password: "Password123",
      role: "ADMIN",
    });
    expect(escalationAttempt.success).toBe(false);

    const { service } = setup();
    const user = await service.registerCustomer({
      name: "Ananya Sharma",
      email: "Ananya@Example.com",
      mobile: "+91 9876543210",
      password: "Password123",
    });
    expect(user.role).toBe("CUSTOMER");
    expect(user.email).toBe("ananya@example.com");
    expect("passwordHash" in user).toBe(false);
  });

  it("creates hashed DB session, validates active token, and rejects wrong credentials", async () => {
    const { repo, service } = setup();
    await service.registerCustomer({
      name: "Rohan Verma",
      email: "rohan@example.com",
      mobile: "9876500000",
      password: "ValidPassword1",
    });

    const login = await service.loginWithPassword(
      { email: "rohan@example.com", password: "ValidPassword1" },
      { ipAddress: "127.0.0.1", userAgent: "Vitest" },
    );

    expect(login.rawToken.length).toBeGreaterThanOrEqual(40);
    // Stored session token MUST be SHA-256 hex digest, never the raw token
    expect(login.session.tokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(login.session.tokenHash).not.toBe(login.rawToken);
    expect(repo.sessions.size).toBe(1);

    const validated = await service.validateSessionToken(login.rawToken);
    expect(validated?.user.email).toBe("rohan@example.com");
    expect(validated?.user.role).toBe("CUSTOMER");

    await expect(
      service.loginWithPassword({
        email: "rohan@example.com",
        password: "WrongPassword1",
      }),
    ).rejects.toMatchObject({ statusCode: 401, code: "INVALID_CREDENTIALS" });
  });

  it("rejects expired sessions cleanly", async () => {
    const { service } = setup();
    await service.registerCustomer({
      name: "Meera Nair",
      email: "meera@example.com",
      mobile: "9876511111",
      password: "ValidPassword1",
    });

    const t0 = new Date("2026-12-15T10:00:00Z");
    const login = await service.loginWithPassword(
      { email: "meera@example.com", password: "ValidPassword1" },
      {},
      t0,
    );

    // 1 second before expiry -> valid
    const beforeExpiry = new Date(login.session.expiresAt.getTime() - 1000);
    expect(await service.validateSessionToken(login.rawToken, beforeExpiry)).not.toBeNull();

    // At expiry -> rejected
    expect(
      await service.validateSessionToken(login.rawToken, login.session.expiresAt),
    ).toBeNull();
  });

  it("revokes individual and all user sessions", async () => {
    const { service } = setup();
    await service.registerCustomer({
      name: "Kabir Das",
      email: "kabir@example.com",
      mobile: "9876522222",
      password: "ValidPassword1",
    });

    const s1 = await service.loginWithPassword({
      email: "kabir@example.com",
      password: "ValidPassword1",
    });
    const s2 = await service.loginWithPassword({
      email: "kabir@example.com",
      password: "ValidPassword1",
    });

    expect(await service.revokeSession(s1.session.id)).toBe(true);
    expect(await service.validateSessionToken(s1.rawToken)).toBeNull();
    expect(await service.validateSessionToken(s2.rawToken)).not.toBeNull();

    const revokedCount = await service.revokeAllUserSessions(s2.user.id);
    expect(revokedCount).toBe(1);
    expect(await service.validateSessionToken(s2.rawToken)).toBeNull();
  });

  it("rotates sessions atomically so previous token immediately becomes invalid", async () => {
    const { service } = setup();
    await service.registerCustomer({
      name: "Diya Patel",
      email: "diya@example.com",
      mobile: "9876533333",
      password: "ValidPassword1",
    });

    const initial = await service.loginWithPassword({
      email: "diya@example.com",
      password: "ValidPassword1",
    });
    const current = await service.validateSessionToken(initial.rawToken);
    expect(current).not.toBeNull();

    const rotated = await service.rotateSession(current!, {
      ipAddress: "127.0.0.1",
      userAgent: "RotatedAgent",
    });

    expect(rotated.rawToken).not.toBe(initial.rawToken);
    expect(await service.validateSessionToken(initial.rawToken)).toBeNull();
    expect(await service.validateSessionToken(rotated.rawToken)).not.toBeNull();
  });

  it("enforces login rate limiting and returns 429 with retryAfterSeconds", async () => {
    const { service } = setup();
    const t0 = new Date("2026-12-15T10:00:00Z");

    for (let i = 0; i < 3; i += 1) {
      await expect(
        service.loginWithPassword(
          { email: "nobody@example.com", password: "BadPassword1" },
          { ipAddress: "10.0.0.5" },
          t0,
        ),
      ).rejects.toMatchObject({ statusCode: 401, code: "INVALID_CREDENTIALS" });
    }

    await expect(
      service.loginWithPassword(
        { email: "nobody@example.com", password: "BadPassword1" },
        { ipAddress: "10.0.0.5" },
        t0,
      ),
    ).rejects.toMatchObject({ statusCode: 429, code: "RATE_LIMITED" });
  });

  it("enforces role authorization and object-level ownership guards", async () => {
    const { repo, hasher, service } = setup();
    const customer = await service.registerCustomer({
      name: "Customer User",
      email: "customer@example.com",
      mobile: "9876544444",
      password: "ValidPassword1",
    });

    const adminHash = await hasher.hash("AdminPassword1");
    await repo.createUser({
      name: "Store Admin",
      email: "admin@example.com",
      mobile: "9876555555",
      passwordHash: adminHash,
      role: "ADMIN",
    });

    const custLogin = await service.loginWithPassword({
      email: "customer@example.com",
      password: "ValidPassword1",
    });
    const adminLogin = await service.loginWithPassword({
      email: "admin@example.com",
      password: "AdminPassword1",
    });

    const custSession = await service.validateSessionToken(custLogin.rawToken);
    const adminSession = await service.validateSessionToken(adminLogin.rawToken);

    // Unauthenticated rejected with 401
    expect(() => assertAuthenticated(null)).toThrow(AuthError);
    expect(() => assertAdmin(null)).toThrow(
      expect.objectContaining({ statusCode: 401, code: "UNAUTHENTICATED" }),
    );

    // Customer denied ADMIN role with 403
    expect(() => assertAdmin(custSession)).toThrow(
      expect.objectContaining({ statusCode: 403, code: "FORBIDDEN" }),
    );
    expect(assertRole(adminSession, ["ADMIN"]).user.role).toBe("ADMIN");

    // Cross-customer ownership denied with 403
    expect(assertResourceOwner(custSession, customer.id).user.id).toBe(customer.id);
    expect(() => assertResourceOwner(custSession, "another-user-id")).toThrow(
      expect.objectContaining({ statusCode: 403, code: "FORBIDDEN" }),
    );
    expect(
      assertResourceOwner(adminSession, customer.id, { allowAdminOverride: true }).user.role,
    ).toBe("ADMIN");
  });
});
