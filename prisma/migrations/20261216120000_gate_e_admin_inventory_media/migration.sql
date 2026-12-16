-- SASA Ayurveda — Gate E Additive Migration: Inventory Movement Ledger, Media Assets & Admin Compliance Columns

-- 1. Enum
CREATE TYPE "InventoryMovementType" AS ENUM (
  'OPENING_STOCK',
  'ADMIN_ADJUSTMENT',
  'CSV_IMPORT',
  'RESERVE',
  'RELEASE_EXPIRED',
  'RELEASE_CANCELLED',
  'COMMIT_SALE',
  'RETURN_RESTOCK'
);

-- 2. Additive Columns on Existing Tables (non-destructive)
ALTER TABLE "store_settings"
  ADD COLUMN "instagram_url" VARCHAR(255),
  ADD COLUMN "facebook_url" VARCHAR(255);

ALTER TABLE "products"
  ADD COLUMN "compliance_reviewed_at" TIMESTAMPTZ(6),
  ADD COLUMN "compliance_reviewed_by_id" UUID,
  ADD COLUMN "internal_compliance_notes" TEXT;

ALTER TABLE "products"
  ADD CONSTRAINT "products_compliance_reviewed_by_id_fkey"
  FOREIGN KEY ("compliance_reviewed_by_id") REFERENCES "users"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "banners"
  ADD COLUMN "alt_text" VARCHAR(255);

-- 3. Inventory Movement Ledger
CREATE TABLE "inventory_movements" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "variant_id" UUID NOT NULL,
  "order_id" UUID,
  "actor_user_id" UUID,
  "movement_type" "InventoryMovementType" NOT NULL,
  "quantity_delta" INTEGER NOT NULL,
  "stock_before" INTEGER NOT NULL,
  "stock_after" INTEGER NOT NULL,
  "reason" VARCHAR(255) NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "inventory_movements_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "inventory_movements_nonnegative_check" CHECK ("stock_before" >= 0 AND "stock_after" >= 0),
  CONSTRAINT "inventory_movements_variant_id_fkey"
    FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "inventory_movements_actor_user_id_fkey"
    FOREIGN KEY ("actor_user_id") REFERENCES "users"("id")
    ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "inventory_movements_variant_id_created_at_idx" ON "inventory_movements"("variant_id", "created_at" DESC);
CREATE INDEX "inventory_movements_order_id_idx" ON "inventory_movements"("order_id");
CREATE INDEX "inventory_movements_created_at_idx" ON "inventory_movements"("created_at" DESC);

-- 4. Persistent Media Assets Metadata
CREATE TABLE "media_assets" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "storage_key" VARCHAR(255) NOT NULL,
  "public_url" VARCHAR(512) NOT NULL,
  "original_filename" VARCHAR(255),
  "mime_type" VARCHAR(64) NOT NULL,
  "byte_size" INTEGER NOT NULL,
  "width" INTEGER NOT NULL,
  "height" INTEGER NOT NULL,
  "alt_text" VARCHAR(255),
  "uploaded_by_id" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "media_assets_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "media_assets_storage_key_key" UNIQUE ("storage_key"),
  CONSTRAINT "media_assets_public_url_key" UNIQUE ("public_url"),
  CONSTRAINT "media_assets_dimensions_check" CHECK ("byte_size" > 0 AND "width" > 0 AND "height" > 0),
  CONSTRAINT "media_assets_uploaded_by_id_fkey"
    FOREIGN KEY ("uploaded_by_id") REFERENCES "users"("id")
    ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "media_assets_created_at_idx" ON "media_assets"("created_at" DESC);
CREATE INDEX "media_assets_uploaded_by_id_idx" ON "media_assets"("uploaded_by_id");
