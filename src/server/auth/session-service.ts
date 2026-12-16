import "server-only";
import {
  defaultPasswordHasher,
  type PasswordHasher,
  VersionedBcryptPasswordHasher,
} from "@/server/auth/password-hasher";
import {
  defaultLoginRateLimiter,
  type RateLimiter,
} from "@/server/auth/rate-limiter";
import {
  generateOpaqueToken,
  hashIpAddress,
  hashOpaqueToken,
} from "@/server/auth/tokens";
import {
  PrismaAuthRepository,
  type AuthRepository,
} from "@/server/repositories/auth.repository";
import {
  toPublicUser,
  type AuthenticatedSession,
  type PublicUser,
  type SessionRecord,
} from "@/types/auth";

export class AuthError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly retryAfterSeconds?: number;

  constructor(
    statusCode: number,
    code: string,
    message: string,
    retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = "AuthError";
    this.statusCode = statusCode;
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export interface SessionMetadata {
  ipAddress?: string | null;
  userAgent?: string | null;
}

export interface CreatedSessionResult {
  rawToken: string;
  session: SessionRecord;
  user: PublicUser;
}

export class SessionService {
  private readonly repo: AuthRepository;
  private readonly hasher: PasswordHasher;
  private readonly rateLimiter: RateLimiter;
  private readonly sessionTtlDays: number;

  constructor(options?: {
    repo?: AuthRepository;
    hasher?: PasswordHasher;
    rateLimiter?: RateLimiter;
    sessionTtlDays?: number;
  }) {
    this.repo = options?.repo ?? new PrismaAuthRepository();
    this.hasher = options?.hasher ?? defaultPasswordHasher;
    this.rateLimiter = options?.rateLimiter ?? defaultLoginRateLimiter;
    this.sessionTtlDays = options?.sessionTtlDays ?? 14;
  }

  /**
   * Public registration ALWAYS creates a CUSTOMER account — never ADMIN.
   */
  async registerCustomer(input: {
    name: string;
    email: string;
    mobile: string;
    password: string;
  }): Promise<PublicUser> {
    const normalizedEmail = input.email.trim().toLowerCase();
    const existing = await this.repo.findUserByEmail(normalizedEmail);
    if (existing) {
      throw new AuthError(
        409,
        "EMAIL_ALREADY_EXISTS",
        "An account with this email address already exists.",
      );
    }

    const passwordHash = await this.hasher.hash(input.password);
    try {
      const created = await this.repo.createUser({
        name: input.name.trim(),
        email: normalizedEmail,
        mobile: input.mobile.trim(),
        passwordHash,
        role: "CUSTOMER",
      });

      return toPublicUser(created);
    } catch (error) {
      const code =
        typeof error === "object" && error !== null && "code" in error
          ? String((error as { code?: unknown }).code)
          : "";
      if (code === "P2002" || code === "23505") {
        throw new AuthError(
          409,
          "EMAIL_ALREADY_EXISTS",
          "An account with this email address already exists.",
        );
      }
      throw error;
    }
  }

  /**
   * Registers a CUSTOMER account and issues an authenticated session immediately.
   * Public registration ALWAYS creates a CUSTOMER account — never ADMIN.
   */
  async registerCustomerWithSession(
    input: {
      name: string;
      email: string;
      mobile: string;
      password: string;
    },
    metadata: SessionMetadata = {},
    now: Date = new Date(),
  ): Promise<CreatedSessionResult> {
    const user = await this.registerCustomer(input);
    const rawToken = generateOpaqueToken(32);
    const tokenHash = hashOpaqueToken(rawToken);
    const expiresAt = new Date(
      now.getTime() + this.sessionTtlDays * 24 * 60 * 60 * 1000,
    );

    const session = await this.repo.createSession({
      userId: user.id,
      tokenHash,
      expiresAt,
      ipAddress: metadata.ipAddress ? metadata.ipAddress.slice(0, 64) : null,
      userAgent: metadata.userAgent ? metadata.userAgent.slice(0, 512) : null,
    });

    return {
      rawToken,
      session,
      user,
    };
  }

  async loginWithPassword(
    input: { email: string; password: string },
    metadata: SessionMetadata = {},
    now: Date = new Date(),
  ): Promise<CreatedSessionResult> {
    const normalizedEmail = input.email.trim().toLowerCase();
    const ipKey = metadata.ipAddress ? hashIpAddress(metadata.ipAddress) : "unknown";
    const limitKey = `login:${normalizedEmail}:${ipKey}`;

    const rateResult = this.rateLimiter.consume(limitKey, now.getTime());
    if (!rateResult.allowed) {
      throw new AuthError(
        429,
        "RATE_LIMITED",
        "Too many login attempts. Please try again later.",
        rateResult.retryAfterSeconds,
      );
    }

    const user = await this.repo.findUserByEmail(normalizedEmail);
    if (!user) {
      if (this.hasher instanceof VersionedBcryptPasswordHasher) {
        await this.hasher.verifyDummy(input.password);
      }
      throw new AuthError(
        401,
        "INVALID_CREDENTIALS",
        "Invalid email address or password.",
      );
    }

    const valid = await this.hasher.verify(input.password, user.passwordHash);
    if (!valid) {
      throw new AuthError(
        401,
        "INVALID_CREDENTIALS",
        "Invalid email address or password.",
      );
    }

    if (user.status !== "ACTIVE") {
      throw new AuthError(
        403,
        "ACCOUNT_SUSPENDED",
        "This account is currently unavailable. Please contact support.",
      );
    }

    this.rateLimiter.reset(limitKey);
    await this.repo.updateLastLogin(user.id, now);

    const rawToken = generateOpaqueToken(32);
    const tokenHash = hashOpaqueToken(rawToken);
    const expiresAt = new Date(
      now.getTime() + this.sessionTtlDays * 24 * 60 * 60 * 1000,
    );

    const session = await this.repo.createSession({
      userId: user.id,
      tokenHash,
      expiresAt,
      ipAddress: metadata.ipAddress ? metadata.ipAddress.slice(0, 64) : null,
      userAgent: metadata.userAgent ? metadata.userAgent.slice(0, 512) : null,
    });

    return {
      rawToken,
      session,
      user: toPublicUser(user),
    };
  }

  async validateSessionToken(
    rawToken: string | undefined | null,
    now: Date = new Date(),
  ): Promise<AuthenticatedSession | null> {
    if (!rawToken || rawToken.length < 32) {
      return null;
    }

    const tokenHash = hashOpaqueToken(rawToken);
    const found = await this.repo.findSessionWithUserByTokenHash(tokenHash);
    if (!found) {
      return null;
    }

    const { session, user } = found;
    if (session.revokedAt !== null) {
      return null;
    }
    if (session.expiresAt.getTime() <= now.getTime()) {
      return null;
    }
    if (user.status !== "ACTIVE") {
      return null;
    }

    return {
      session,
      user: toPublicUser(user),
    };
  }

  async revokeSession(sessionId: string, now: Date = new Date()): Promise<boolean> {
    return this.repo.revokeSessionById(sessionId, now);
  }

  async revokeAllUserSessions(
    userId: string,
    now: Date = new Date(),
  ): Promise<number> {
    return this.repo.revokeAllUserSessions(userId, now);
  }

  async rotateSession(
    current: AuthenticatedSession,
    metadata: SessionMetadata = {},
    now: Date = new Date(),
  ): Promise<CreatedSessionResult> {
    const rawToken = generateOpaqueToken(32);
    const tokenHash = hashOpaqueToken(rawToken);
    const expiresAt = new Date(
      now.getTime() + this.sessionTtlDays * 24 * 60 * 60 * 1000,
    );

    const session = await this.repo.rotateSession(
      current.session.id,
      {
        userId: current.user.id,
        tokenHash,
        expiresAt,
        ipAddress: metadata.ipAddress ? metadata.ipAddress.slice(0, 64) : null,
        userAgent: metadata.userAgent ? metadata.userAgent.slice(0, 512) : null,
      },
      now,
    );

    return {
      rawToken,
      session,
      user: current.user,
    };
  }
}

export const defaultSessionService = new SessionService();
