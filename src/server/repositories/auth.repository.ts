import "server-only";
import type { PrismaClient } from "@/generated/prisma/client";
import { getPrismaClient } from "@/server/db/prisma";
import type { AuthUserRecord, SessionRecord, UserRole } from "@/types/auth";

export interface CreateUserInput {
  name: string;
  email: string;
  mobile: string;
  passwordHash: string;
  role: UserRole;
}

export interface CreateSessionInput {
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  ipAddress: string | null;
  userAgent: string | null;
}

export interface AuthRepository {
  findUserByEmail(email: string): Promise<AuthUserRecord | null>;
  findUserById(id: string): Promise<AuthUserRecord | null>;
  createUser(input: CreateUserInput): Promise<AuthUserRecord>;
  updateLastLogin(userId: string, at: Date): Promise<void>;
  createSession(input: CreateSessionInput): Promise<SessionRecord>;
  findSessionWithUserByTokenHash(
    tokenHash: string,
  ): Promise<{ session: SessionRecord; user: AuthUserRecord } | null>;
  revokeSessionById(sessionId: string, revokedAt: Date): Promise<boolean>;
  revokeAllUserSessions(userId: string, revokedAt: Date): Promise<number>;
  rotateSession(
    previousSessionId: string,
    nextSession: CreateSessionInput,
    revokedAt: Date,
  ): Promise<SessionRecord>;
}

export class PrismaAuthRepository implements AuthRepository {
  private readonly injectedClient?: PrismaClient;

  constructor(prismaClient?: PrismaClient) {
    this.injectedClient = prismaClient;
  }

  private db(): PrismaClient {
    return this.injectedClient ?? getPrismaClient();
  }

  async findUserByEmail(email: string): Promise<AuthUserRecord | null> {
    const prisma = this.db();
    return prisma.user.findUnique({
      where: { email: email.trim().toLowerCase() },
    });
  }

  async findUserById(id: string): Promise<AuthUserRecord | null> {
    const prisma = this.db();
    return prisma.user.findUnique({ where: { id } });
  }

  async createUser(input: CreateUserInput): Promise<AuthUserRecord> {
    const prisma = this.db();
    return prisma.user.create({
      data: {
        name: input.name.trim(),
        email: input.email.trim().toLowerCase(),
        mobile: input.mobile.trim(),
        passwordHash: input.passwordHash,
        role: input.role,
      },
    });
  }

  async updateLastLogin(userId: string, at: Date): Promise<void> {
    const prisma = this.db();
    await prisma.user.update({
      where: { id: userId },
      data: { lastLoginAt: at },
    });
  }

  async createSession(input: CreateSessionInput): Promise<SessionRecord> {
    const prisma = this.db();
    return prisma.session.create({
      data: {
        userId: input.userId,
        tokenHash: input.tokenHash,
        expiresAt: input.expiresAt,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
      },
    });
  }

  async findSessionWithUserByTokenHash(
    tokenHash: string,
  ): Promise<{ session: SessionRecord; user: AuthUserRecord } | null> {
    const prisma = this.db();
    const record = await prisma.session.findUnique({
      where: { tokenHash },
      include: { user: true },
    });
    if (!record) {
      return null;
    }
    const { user, ...session } = record;
    return { session, user };
  }

  async revokeSessionById(sessionId: string, revokedAt: Date): Promise<boolean> {
    const prisma = this.db();
    const updated = await prisma.session.updateMany({
      where: { id: sessionId, revokedAt: null },
      data: { revokedAt },
    });
    return updated.count > 0;
  }

  async revokeAllUserSessions(userId: string, revokedAt: Date): Promise<number> {
    const prisma = this.db();
    const updated = await prisma.session.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt },
    });
    return updated.count;
  }

  async rotateSession(
    previousSessionId: string,
    nextSession: CreateSessionInput,
    revokedAt: Date,
  ): Promise<SessionRecord> {
    const prisma = this.db();
    return prisma.$transaction(async (tx) => {
      await tx.session.updateMany({
        where: { id: previousSessionId, revokedAt: null },
        data: { revokedAt },
      });
      return tx.session.create({
        data: {
          userId: nextSession.userId,
          tokenHash: nextSession.tokenHash,
          expiresAt: nextSession.expiresAt,
          ipAddress: nextSession.ipAddress,
          userAgent: nextSession.userAgent,
        },
      });
    });
  }
}
