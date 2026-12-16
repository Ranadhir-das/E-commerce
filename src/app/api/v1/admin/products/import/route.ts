import { z } from "zod";
import { requireAdminMutation } from "@/server/auth/admin-guard";
import { defaultCsvProductImportService } from "@/server/services/csv-import.service";
import { apiOk, handleApiError } from "@/server/services/http";
import { parseJsonBody } from "@/server/services/request-context";

export const dynamic = "force-dynamic";

const importRequestSchema = z
  .object({
    csvText: z.string().min(1, "CSV content is required."),
    dryRun: z.boolean().default(true),
  })
  .strict();

export async function POST(request: Request) {
  try {
    const admin = await requireAdminMutation(request);
    const body = await parseJsonBody(request);
    const input = importRequestSchema.parse(body);

    const result = await defaultCsvProductImportService.importCsv(
      admin,
      input.csvText,
      { dryRun: input.dryRun },
    );

    const status = !result.valid ? 422 : result.dryRun ? 200 : 201;
    const response = apiOk(result, { status });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
