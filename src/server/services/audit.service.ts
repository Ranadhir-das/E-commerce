import "server-only";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { getPrismaClient } from "@/server/db/prisma";

const FORBIDDEN_AUDIT_KEY_PATTERN =
  /(password|secret|token|cookie|authorization|credential|smtp_?pass|private_?key|card_?number|cvv|hash)/i;

/**
 * Recursively strips any key that could contain credentials, tokens, hashes, or secrets
 * before persisting audit metadata to `audit_logs.metadata_sanitized`.
 */
export function sanitizeAuditMetadata(
  input: unknown,
  depth = 0,
): Prisma.InputJsonValue {
  if (depth > 5) {
    return "[TRUNCATED]";
  }
  if (input === null || input === undefined) {
    return null as unknown as Prisma.InputJsonValue;
  }
  if (typeof input === "string") {
    return input.length > 500 ? `${input.slice(0, 500)}…` : input;
  }
  if (typeof input === "number" || typeof input === "boolean") {
    return input;
  }
  if (input instanceof Date) {
    return input.toISOString();
  }
  if (Array.isArray(input)) {
    return input.slice(0, 50).map((item) => sanitizeAuditMetadata(item, depth + 1));
  }
  if (typeof input === "object") {
    const clean: Record<string, Prisma.InputJsonValue> = {};
    for (const [key, value] of Object.entries(input)) {
      if (FORBIDDEN_AUDIT_KEY_PATTERN.test(key)) {
        continue;
      }
      if (value === undefined) {
        continue;
      }
      clean[key] = sanitizeAuditMetadata(value, depth + 1);
    }
    return clean;
  }
  return String(input);
}

export interface AuditLogInput {
  actorUserId: string | null;
  actorRole: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
}

/**
 * Transaction-safe audit log writer. Pass `tx` inside `$transaction(...)` so
 * sensitive mutations and their audit record commit or roll back atomically.
 */
export async function recordAuditLog(
  dbOrTx: PrismaClient | Prisma.TransactionClient,
  entry: AuditLogInput,
): Promise<void> {
  await dbOrTx.auditLog.create({
    data: {
      actorUserId: entry.actorUserId,
      actorRole: entry.actorRole.slice(0, 32),
      action: entry.action.slice(0, 80),
      entityType: entry.entityType.slice(0, 64),
      entityId: entry.entityId ? entry.entityId.slice(0, 64) : null,
      metadataSanitized: sanitizeAuditMetadata(entry.metadata ?? {}),
    },
  });
}

export interface AuditLogDTO {
  id: string;
  actorUserId: string | null;
  actorName: string | null;
  actorEmail: string | null;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string | null;
  metadata: unknown;
  createdAt: string;
}

export class AuditLogService {
  private readonly prisma?: PrismaClient;

  constructor(prisma?: PrismaClient) {
    this.prisma = prisma;
  }

  private get db(): PrismaClient {
    return this.prisma ?? getPrismaClient();
  }

  /**
   * Read-only paginated audit trail for ADMIN operators.
   * Audit records are immutable through ordinary administration workflows.
   */
  async listAuditLogs(options: {
    page?: number;
    limit?: number;
    action?: string;
    entityType?: string;
    actorUserId?: string;
  } = {}): Promise<{
    items: AuditLogDTO[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    entityTypes: string[];
  }> {
    const page = Math.max(1, options.page ?? 1);
    const limit = Math.min(100, Math.max(1, options.limit ?? 25));

    const where: Prisma.AuditLogWhereInput = {
      ...(options.action?.trim()
        ? { action: { contains: options.action.trim(), mode: "insensitive" } }
        : {}),
      ...(options.entityType?.trim()
        ? { entityType: { equals: options.entityType.trim(), mode: "insensitive" } }
        : {}),
      ...(options.actorUserId?.trim() ? { actorUserId: options.actorUserId.trim() } : {}),
    };

    const [total, rows, distinctTypes] = await Promise.all([
      this.db.auditLog.count({ where }),
      this.db.auditLog.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          actor: { select: { name: true, email: true } },
        },
      }),
      this.db.auditLog.findMany({
        distinct: ["entityType"],
        select: { entityType: true },
        orderBy: { entityType: "asc" },
      }),
    ]);

    return {
      items: rows.map((row) => ({
        id: row.id,
        actorUserId: row.actorUserId,
        actorName: row.actor?.name ?? null,
        actorEmail: row.actor?.email ?? null,
        actorRole: row.actorRole,
        action: row.action,
        entityType: row.entityType,
        entityId: row.entityId,
        metadata: row.metadataSanitized,
        createdAt: row.createdAt.toISOString(),
      })),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      entityTypes: distinctTypes.map((d) => d.entityType),
    };
  }
}

export const defaultAuditLogService = new AuditLogService();
