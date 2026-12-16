import "server-only";
import type { Address, PrismaClient } from "@/generated/prisma/client";
import { getPrismaClient } from "@/server/db/prisma";
import { DomainError } from "@/server/services/domain-errors";
import type { CustomerAddressDTO } from "@/types/account";
import type {
  AddressCreateInput,
  AddressUpdateInput,
} from "@/server/validation/address";

const MAX_ADDRESSES_PER_CUSTOMER = 25;

function toAddressDTO(record: Address): CustomerAddressDTO {
  return {
    id: record.id,
    label: record.label,
    recipientName: record.recipientName,
    phone: record.phone,
    line1: record.line1,
    line2: record.line2,
    landmark: record.landmark,
    city: record.city,
    state: record.state,
    postalCode: record.postalCode,
    country: record.country,
    isDefault: record.isDefault,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

export class AddressService {
  private readonly prisma?: PrismaClient;

  constructor(prisma?: PrismaClient) {
    this.prisma = prisma;
  }

  private get db(): PrismaClient {
    return this.prisma ?? getPrismaClient();
  }

  async listAddresses(userId: string): Promise<CustomerAddressDTO[]> {
    const rows = await this.db.address.findMany({
      where: { userId },
      orderBy: [{ isDefault: "desc" }, { updatedAt: "desc" }],
    });
    return rows.map(toAddressDTO);
  }

  async getAddress(
    userId: string,
    addressId: string,
  ): Promise<CustomerAddressDTO> {
    const existing = await this.db.address.findUnique({
      where: { id: addressId },
    });
    if (!existing) {
      throw new DomainError(
        404,
        "ADDRESS_NOT_FOUND",
        "Saved address was not found.",
      );
    }
    if (existing.userId !== userId) {
      throw new DomainError(
        403,
        "FORBIDDEN",
        "You do not have permission to access this address.",
      );
    }
    return toAddressDTO(existing);
  }

  async createAddress(
    userId: string,
    input: AddressCreateInput,
  ): Promise<CustomerAddressDTO> {
    const created = await this.db.$transaction(async (tx) => {
      // Serialize default-address mutations per customer
      await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM users WHERE id = ${userId}::uuid FOR UPDATE
      `;

      const existingCount = await tx.address.count({ where: { userId } });
      if (existingCount >= MAX_ADDRESSES_PER_CUSTOMER) {
        throw new DomainError(
          400,
          "ADDRESS_LIMIT_REACHED",
          `You can save up to ${MAX_ADDRESSES_PER_CUSTOMER} delivery addresses per account.`,
        );
      }

      const shouldBeDefault = existingCount === 0 || Boolean(input.isDefault);
      if (shouldBeDefault) {
        await tx.address.updateMany({
          where: { userId, isDefault: true },
          data: { isDefault: false },
        });
      }

      return tx.address.create({
        data: {
          userId,
          label: input.label ?? null,
          recipientName: input.recipientName,
          phone: input.phone,
          line1: input.line1,
          line2: input.line2 ?? null,
          landmark: input.landmark ?? null,
          city: input.city,
          state: input.state,
          postalCode: input.postalCode,
          country: input.country,
          isDefault: shouldBeDefault,
        },
      });
    });

    return toAddressDTO(created);
  }

  async updateAddress(
    userId: string,
    addressId: string,
    input: AddressUpdateInput,
  ): Promise<CustomerAddressDTO> {
    const updated = await this.db.$transaction(async (tx) => {
      await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM users WHERE id = ${userId}::uuid FOR UPDATE
      `;

      const existing = await tx.address.findUnique({
        where: { id: addressId },
      });
      if (!existing) {
        throw new DomainError(
          404,
          "ADDRESS_NOT_FOUND",
          "Saved address was not found.",
        );
      }
      if (existing.userId !== userId) {
        throw new DomainError(
          403,
          "FORBIDDEN",
          "You do not have permission to modify this address.",
        );
      }

      let nextDefault = existing.isDefault;
      if (input.isDefault === true) {
        if (!existing.isDefault) {
          await tx.address.updateMany({
            where: { userId, isDefault: true },
            data: { isDefault: false },
          });
        }
        nextDefault = true;
      } else if (input.isDefault === false && existing.isDefault) {
        const replacement = await tx.address.findFirst({
          where: { userId, id: { not: existing.id } },
          orderBy: { updatedAt: "desc" },
        });
        if (replacement) {
          nextDefault = false;
          // Clear current default first so partial unique index never conflicts
          await tx.address.update({
            where: { id: existing.id },
            data: { isDefault: false },
          });
          await tx.address.update({
            where: { id: replacement.id },
            data: { isDefault: true },
          });
        } else {
          // Only saved address remains default for checkout readiness
          nextDefault = true;
        }
      }

      return tx.address.update({
        where: { id: existing.id },
        data: {
          label: input.label ?? null,
          recipientName: input.recipientName,
          phone: input.phone,
          line1: input.line1,
          line2: input.line2 ?? null,
          landmark: input.landmark ?? null,
          city: input.city,
          state: input.state,
          postalCode: input.postalCode,
          country: input.country,
          isDefault: nextDefault,
        },
      });
    });

    return toAddressDTO(updated);
  }

  async setDefaultAddress(
    userId: string,
    addressId: string,
  ): Promise<CustomerAddressDTO> {
    const updated = await this.db.$transaction(async (tx) => {
      await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM users WHERE id = ${userId}::uuid FOR UPDATE
      `;

      const existing = await tx.address.findUnique({
        where: { id: addressId },
      });
      if (!existing) {
        throw new DomainError(
          404,
          "ADDRESS_NOT_FOUND",
          "Saved address was not found.",
        );
      }
      if (existing.userId !== userId) {
        throw new DomainError(
          403,
          "FORBIDDEN",
          "You do not have permission to update this address.",
        );
      }

      if (existing.isDefault) {
        return existing;
      }

      await tx.address.updateMany({
        where: { userId, isDefault: true },
        data: { isDefault: false },
      });

      return tx.address.update({
        where: { id: existing.id },
        data: { isDefault: true },
      });
    });

    return toAddressDTO(updated);
  }

  async deleteAddress(
    userId: string,
    addressId: string,
  ): Promise<{ deletedId: string; promotedDefaultId: string | null }> {
    return this.db.$transaction(async (tx) => {
      await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM users WHERE id = ${userId}::uuid FOR UPDATE
      `;

      const existing = await tx.address.findUnique({
        where: { id: addressId },
      });
      if (!existing) {
        throw new DomainError(
          404,
          "ADDRESS_NOT_FOUND",
          "Saved address was not found.",
        );
      }
      if (existing.userId !== userId) {
        throw new DomainError(
          403,
          "FORBIDDEN",
          "You do not have permission to delete this address.",
        );
      }

      await tx.address.delete({ where: { id: existing.id } });

      let promotedDefaultId: string | null = null;
      if (existing.isDefault) {
        const nextDefault = await tx.address.findFirst({
          where: { userId },
          orderBy: { updatedAt: "desc" },
        });
        if (nextDefault) {
          await tx.address.update({
            where: { id: nextDefault.id },
            data: { isDefault: true },
          });
          promotedDefaultId = nextDefault.id;
        }
      }

      return { deletedId: existing.id, promotedDefaultId };
    });
  }
}

export const defaultAddressService = new AddressService();
