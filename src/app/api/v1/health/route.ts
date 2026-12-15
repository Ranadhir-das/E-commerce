import { NextResponse } from "next/server";
import { checkDatabaseHealth } from "@/server/db/prisma";

export const dynamic = "force-dynamic";

export async function GET() {
  const db = await checkDatabaseHealth();
  return NextResponse.json(
    {
      success: true,
      data: {
        service: "sasa-ayurveda-ecommerce",
        phase: "gate-b-foundation",
        status: "ok",
        database: db.status,
        timestampUtc: new Date().toISOString(),
      },
    },
    {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    },
  );
}
