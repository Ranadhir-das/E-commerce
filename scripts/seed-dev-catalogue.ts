import "dotenv/config";
import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import {
  assertSafeSeedEnvironment,
  seedDevCatalogue,
} from "../src/server/db/seed-fixtures";

async function main() {
  const targetArg = process.argv.find((a) => a.startsWith("--target="));
  const target = targetArg ? targetArg.split("=")[1] : "dev";

  if (target !== "dev" && target !== "test") {
    throw new Error("Invalid --target value. Use --target=dev or --target=test.");
  }

  const dbUrl =
    target === "test" ? process.env.TEST_DATABASE_URL : process.env.DATABASE_URL;
  const parsed = assertSafeSeedEnvironment(dbUrl, process.env.NODE_ENV);
  const dbName = parsed.pathname.replace(/^\//, "");

  const pool = new Pool({ connectionString: dbUrl, max: 2 });
  const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

  try {
    const summary = await seedDevCatalogue(prisma);
    console.log(
      `[seed-dev-catalogue] Seeded ${dbName} cleanly: ${summary.categoriesCount} categories/subcategories, ${summary.productsCount} products (${summary.publishedProductsCount} published, 1 draft, 1 archived), ${summary.couponsCount} sample coupons.`,
    );
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}

main().catch((err) => {
  console.error("[seed-dev-catalogue] ERROR:", err instanceof Error ? err.message : err);
  process.exit(1);
});
