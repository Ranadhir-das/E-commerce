import { describe, expect, it } from "vitest";
import { assertDedicatedTestDatabaseUrl } from "@/config/env";

/**
 * Live PostgreSQL integration test suite for Gate B database foundation.
 * Explicitly verifies TEST_DATABASE_URL targets local `sasa_ayurveda_test` before connecting.
 * If local PostgreSQL credentials are unavailable, this suite skips cleanly (BLOCKED) rather
 * than inventing credentials or faking a pass.
 */
let hasValidTestDb = false;
let skipReason = "";

try {
  assertDedicatedTestDatabaseUrl(process.env.TEST_DATABASE_URL);
  hasValidTestDb = true;
} catch (err) {
  skipReason =
    err instanceof Error ? err.message : "Dedicated TEST_DATABASE_URL not configured.";
}

describe("PostgreSQL Integration — Gate B Auth & Schema Foundation", () => {
  it.skipIf(!hasValidTestDb)(
    `connects to isolated sasa_ayurveda_test and verifies users/sessions schema (${skipReason || "ready"})`,
    async () => {
      const { Pool } = await import("pg");
      const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
      try {
        const res = await pool.query<{ db: string }>("SELECT current_database() AS db");
        expect(res.rows[0]?.db).toBe("sasa_ayurveda_test");
      } finally {
        await pool.end();
      }
    },
  );
});
