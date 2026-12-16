import {
  requireAdminMutation,
  requireAdminRequest,
} from "@/server/auth/admin-guard";
import { defaultAdminCatalogueService } from "@/server/services/admin-catalogue.service";
import { apiOk, handleApiError } from "@/server/services/http";
import { parseJsonBody } from "@/server/services/request-context";
import {
  adminPaginationQuerySchema,
  adminProductSchema,
} from "@/server/validation/admin";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    await requireAdminRequest(request);
    const url = new URL(request.url);
    const base = adminPaginationQuerySchema.parse({
      page: url.searchParams.get("page") ?? undefined,
      limit: url.searchParams.get("limit") ?? "15",
      q: url.searchParams.get("q") ?? undefined,
    });
    const statusRaw = url.searchParams.get("status");
    const status =
      statusRaw === "DRAFT" || statusRaw === "PUBLISHED" || statusRaw === "ARCHIVED"
        ? statusRaw
        : undefined;
    const stockRaw = url.searchParams.get("stock");
    const stockFilter =
      stockRaw === "in_stock" ||
      stockRaw === "low_stock" ||
      stockRaw === "out_of_stock"
        ? stockRaw
        : "all";
    const categoryId = url.searchParams.get("categoryId")?.trim() || undefined;

    const result = await defaultAdminCatalogueService.listProducts({
      page: base.page,
      limit: base.limit,
      q: base.q,
      categoryId,
      status,
      stockFilter,
    });

    const response = apiOk(result, {
      meta: {
        page: result.page,
        limit: result.limit,
        total: result.total,
        totalPages: result.totalPages,
      },
    });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const admin = await requireAdminMutation(request);
    const body = await parseJsonBody(request);
    const input = adminProductSchema.parse(body);
    const product = await defaultAdminCatalogueService.createProduct(admin, input);
    const response = apiOk({ product }, { status: 201 });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
