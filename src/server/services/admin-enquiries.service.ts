import "server-only";
import type {
  Enquiry,
  EnquiryStatus,
  EnquiryType,
  Prisma,
  PrismaClient,
} from "@/generated/prisma/client";
import { getPrismaClient } from "@/server/db/prisma";
import { recordAuditLog } from "@/server/services/audit.service";
import { DomainError } from "@/server/services/domain-errors";
import type { AuthenticatedSession } from "@/types/auth";

export interface AdminEnquiryDTO {
  id: string;
  enquiryType: EnquiryType;
  fullName: string;
  email: string;
  phone: string;
  city: string | null;
  state: string | null;
  companyOrExperience: string | null;
  subject: string | null;
  message: string;
  consentAccepted: boolean;
  status: EnquiryStatus;
  adminNotes: string | null;
  createdAt: string;
  updatedAt: string;
}

function toAdminEnquiryDTO(row: Enquiry): AdminEnquiryDTO {
  return {
    id: row.id,
    enquiryType: row.enquiryType,
    fullName: row.fullName,
    email: row.email,
    phone: row.phone,
    city: row.city,
    state: row.state,
    companyOrExperience: row.companyOrExperience,
    subject: row.subject,
    message: row.message,
    consentAccepted: row.consentAccepted,
    status: row.status,
    adminNotes: row.adminNotes,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export class AdminEnquiriesService {
  private readonly prisma?: PrismaClient;

  constructor(prisma?: PrismaClient) {
    this.prisma = prisma;
  }

  private get db(): PrismaClient {
    return this.prisma ?? getPrismaClient();
  }

  async listEnquiries(options: {
    page?: number;
    limit?: number;
    q?: string;
    enquiryType?: EnquiryType;
    status?: EnquiryStatus;
    from?: string;
    to?: string;
  } = {}): Promise<{
    items: AdminEnquiryDTO[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    counts: {
      totalAll: number;
      newCount: number;
      inProgressCount: number;
      respondedCount: number;
      closedCount: number;
    };
  }> {
    const page = Math.max(1, options.page ?? 1);
    const limit = Math.min(100, Math.max(1, options.limit ?? 20));
    const q = options.q?.trim();

    const createdAtFilter: Prisma.DateTimeFilter = {};
    if (options.from && !Number.isNaN(Date.parse(options.from))) {
      createdAtFilter.gte = new Date(options.from);
    }
    if (options.to && !Number.isNaN(Date.parse(options.to))) {
      const endDate = new Date(options.to);
      if (options.to.length <= 10) {
        endDate.setUTCHours(23, 59, 59, 999);
      }
      createdAtFilter.lte = endDate;
    }

    const where: Prisma.EnquiryWhereInput = {
      ...(options.enquiryType ? { enquiryType: options.enquiryType } : {}),
      ...(options.status ? { status: options.status } : {}),
      ...(Object.keys(createdAtFilter).length > 0 ? { createdAt: createdAtFilter } : {}),
      ...(q
        ? {
            OR: [
              { fullName: { contains: q, mode: "insensitive" } },
              { email: { contains: q, mode: "insensitive" } },
              { phone: { contains: q, mode: "insensitive" } },
              { subject: { contains: q, mode: "insensitive" } },
              { city: { contains: q, mode: "insensitive" } },
              { message: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
    };

    const [total, rows, grouped] = await Promise.all([
      this.db.enquiry.count({ where }),
      this.db.enquiry.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.db.enquiry.groupBy({
        by: ["status"],
        _count: { _all: true },
      }),
    ]);

    const statusCount = (status: EnquiryStatus) =>
      grouped.find((g) => g.status === status)?._count._all ?? 0;

    return {
      items: rows.map(toAdminEnquiryDTO),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      counts: {
        totalAll: grouped.reduce((sum, g) => sum + g._count._all, 0),
        newCount: statusCount("NEW"),
        inProgressCount: statusCount("IN_PROGRESS"),
        respondedCount: statusCount("RESPONDED"),
        closedCount: statusCount("CLOSED"),
      },
    };
  }

  async getEnquiryById(id: string): Promise<AdminEnquiryDTO> {
    const row = await this.db.enquiry.findUnique({ where: { id } });
    if (!row) {
      throw new DomainError(404, "ENQUIRY_NOT_FOUND", "Enquiry record not found.");
    }
    return toAdminEnquiryDTO(row);
  }

  async updateEnquiry(
    admin: AuthenticatedSession,
    id: string,
    input: { status: EnquiryStatus; adminNotes: string | null },
  ): Promise<AdminEnquiryDTO> {
    const existing = await this.db.enquiry.findUnique({ where: { id } });
    if (!existing) {
      throw new DomainError(404, "ENQUIRY_NOT_FOUND", "Enquiry record not found.");
    }

    const updated = await this.db.$transaction(async (tx) => {
      const enquiry = await tx.enquiry.update({
        where: { id },
        data: {
          status: input.status,
          adminNotes: input.adminNotes,
        },
      });

      await recordAuditLog(tx, {
        actorUserId: admin.user.id,
        actorRole: admin.user.role,
        action: "ENQUIRY_UPDATED",
        entityType: "Enquiry",
        entityId: enquiry.id,
        metadata: {
          enquiryType: enquiry.enquiryType,
          previousStatus: existing.status,
          status: enquiry.status,
          hasAdminNotes: Boolean(enquiry.adminNotes),
        },
      });

      return enquiry;
    });

    return toAdminEnquiryDTO(updated);
  }
}

export const defaultAdminEnquiriesService = new AdminEnquiriesService();
