-- SASA Ayurveda — Gate F Additive Migration:
-- Checkout, Orders, Payments, Webhooks, Refunds, Invoices, Stock Reservations,
-- Fulfilment History, Coupon Redemptions, Order Requests, Verified Reviews & Notifications

-- 1. Enums
CREATE TYPE "PaymentMethod" AS ENUM ('RAZORPAY', 'COD');

CREATE TYPE "OrderPaymentStatus" AS ENUM (
  'PENDING',
  'AWAITING_COD',
  'AUTHORIZED',
  'CAPTURED',
  'FAILED',
  'PARTIALLY_REFUNDED',
  'REFUNDED',
  'COD_FAILED'
);

CREATE TYPE "OrderFulfilmentStatus" AS ENUM (
  'PLACED',
  'CONFIRMED',
  'PACKED',
  'SHIPPED',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
  'CANCELLED',
  'RETURNED'
);

CREATE TYPE "OrderReconciliationStatus" AS ENUM (
  'NORMAL',
  'PAID_OUT_OF_STOCK_REVIEW',
  'MANUAL_REVIEW'
);

CREATE TYPE "PaymentAttemptStatus" AS ENUM (
  'CREATED',
  'PENDING',
  'AUTHORIZED',
  'CAPTURED',
  'FAILED',
  'PARTIALLY_REFUNDED',
  'REFUNDED'
);

CREATE TYPE "RefundStatus" AS ENUM (
  'REQUESTED',
  'PROCESSING',
  'COMPLETED',
  'FAILED',
  'REJECTED'
);

CREATE TYPE "StockReservationStatus" AS ENUM (
  'ACTIVE',
  'COMMITTED',
  'EXPIRED',
  'RELEASED'
);

CREATE TYPE "CouponRedemptionStatus" AS ENUM (
  'RESERVED',
  'APPLIED',
  'RELEASED'
);

CREATE TYPE "OrderRequestType" AS ENUM ('CANCELLATION', 'RETURN');

CREATE TYPE "OrderRequestStatus" AS ENUM (
  'PENDING',
  'UNDER_REVIEW',
  'APPROVED',
  'REJECTED',
  'RESOLVED'
);

CREATE TYPE "ReviewStatus" AS ENUM (
  'PENDING',
  'APPROVED',
  'REJECTED',
  'ARCHIVED'
);

CREATE TYPE "ActorType" AS ENUM ('CUSTOMER', 'ADMIN', 'SYSTEM', 'WEBHOOK');

CREATE TYPE "NotificationStatus" AS ENUM ('PENDING', 'SENT', 'FAILED');

-- 2. Sequences for Concurrency-Safe Order & Invoice Numbers
CREATE SEQUENCE "order_number_seq" START WITH 1001 INCREMENT BY 1 NO MINVALUE NO MAXVALUE CACHE 1;
CREATE SEQUENCE "invoice_number_seq" START WITH 1001 INCREMENT BY 1 NO MINVALUE NO MAXVALUE CACHE 1;

-- 3. Additive Commerce Configuration Columns on store_settings
ALTER TABLE "store_settings"
  ADD COLUMN "serviceable_states" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "serviceable_pin_prefixes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "cancellation_window_hours" INTEGER NOT NULL DEFAULT 24,
  ADD COLUMN "return_window_days" INTEGER NOT NULL DEFAULT 7,
  ADD COLUMN "commerce_rules_verified" BOOLEAN NOT NULL DEFAULT false;

-- 4. Orders
CREATE TABLE "orders" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "order_number" VARCHAR(32) NOT NULL,
  "user_id" UUID NOT NULL,
  "idempotency_key" VARCHAR(128) NOT NULL,
  "payment_method" "PaymentMethod" NOT NULL,
  "payment_status" "OrderPaymentStatus" NOT NULL,
  "fulfilment_status" "OrderFulfilmentStatus" NOT NULL,
  "reconciliation_status" "OrderReconciliationStatus" NOT NULL DEFAULT 'NORMAL',
  "currency" CHAR(3) NOT NULL DEFAULT 'INR',
  "subtotal_paise" INTEGER NOT NULL,
  "discount_paise" INTEGER NOT NULL DEFAULT 0,
  "shipping_paise" INTEGER NOT NULL DEFAULT 0,
  "cod_fee_paise" INTEGER NOT NULL DEFAULT 0,
  "taxable_paise" INTEGER NOT NULL DEFAULT 0,
  "tax_paise" INTEGER NOT NULL DEFAULT 0,
  "cgst_paise" INTEGER NOT NULL DEFAULT 0,
  "sgst_paise" INTEGER NOT NULL DEFAULT 0,
  "igst_paise" INTEGER NOT NULL DEFAULT 0,
  "tax_mode" "TaxMode" NOT NULL DEFAULT 'INCLUSIVE',
  "total_paise" INTEGER NOT NULL,
  "coupon_code_snapshot" VARCHAR(40),
  "shipping_address_snapshot" JSONB NOT NULL,
  "billing_address_snapshot" JSONB NOT NULL,
  "courier_name" VARCHAR(120),
  "tracking_number" VARCHAR(120),
  "tracking_url" VARCHAR(512),
  "estimated_delivery_date" TIMESTAMPTZ(6),
  "shipment_notes" TEXT,
  "admin_notes" TEXT,
  "cancellation_reason" TEXT,
  "cod_collected_at" TIMESTAMPTZ(6),
  "cod_collected_by_id" UUID,
  "placed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "confirmed_at" TIMESTAMPTZ(6),
  "packed_at" TIMESTAMPTZ(6),
  "shipped_at" TIMESTAMPTZ(6),
  "out_for_delivery_at" TIMESTAMPTZ(6),
  "delivered_at" TIMESTAMPTZ(6),
  "cancelled_at" TIMESTAMPTZ(6),
  "returned_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "orders_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "orders_order_number_key" UNIQUE ("order_number"),
  CONSTRAINT "orders_idempotency_key_key" UNIQUE ("idempotency_key"),
  CONSTRAINT "orders_amounts_nonnegative_check" CHECK (
    "subtotal_paise" >= 0 AND
    "discount_paise" >= 0 AND
    "shipping_paise" >= 0 AND
    "cod_fee_paise" >= 0 AND
    "taxable_paise" >= 0 AND
    "tax_paise" >= 0 AND
    "cgst_paise" >= 0 AND
    "sgst_paise" >= 0 AND
    "igst_paise" >= 0 AND
    "total_paise" >= 0
  ),
  CONSTRAINT "orders_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "orders_cod_collected_by_id_fkey"
    FOREIGN KEY ("cod_collected_by_id") REFERENCES "users"("id")
    ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "orders_user_id_created_at_idx" ON "orders"("user_id", "created_at" DESC);
CREATE INDEX "orders_fulfilment_status_created_at_idx" ON "orders"("fulfilment_status", "created_at" DESC);
CREATE INDEX "orders_payment_status_created_at_idx" ON "orders"("payment_status", "created_at" DESC);
CREATE INDEX "orders_reconciliation_status_created_at_idx" ON "orders"("reconciliation_status", "created_at" DESC);
CREATE INDEX "orders_placed_at_idx" ON "orders"("placed_at" DESC);

-- Wire existing inventory_movements.order_id foreign key cleanly
ALTER TABLE "inventory_movements"
  ADD CONSTRAINT "inventory_movements_order_id_fkey"
  FOREIGN KEY ("order_id") REFERENCES "orders"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

-- 5. Order Items (Immutable Snapshots)
CREATE TABLE "order_items" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "order_id" UUID NOT NULL,
  "product_id" UUID NOT NULL,
  "variant_id" UUID NOT NULL,
  "sku_snapshot" VARCHAR(64) NOT NULL,
  "product_title_snapshot" VARCHAR(200) NOT NULL,
  "pack_label_snapshot" VARCHAR(120) NOT NULL,
  "image_url_snapshot" TEXT,
  "hsn_code_snapshot" VARCHAR(20),
  "gst_rate_bps_snapshot" INTEGER NOT NULL DEFAULT 0,
  "mrp_paise_snapshot" INTEGER NOT NULL,
  "unit_price_paise_snapshot" INTEGER NOT NULL,
  "quantity" INTEGER NOT NULL,
  "line_subtotal_paise" INTEGER NOT NULL,
  "discount_paise" INTEGER NOT NULL DEFAULT 0,
  "taxable_paise" INTEGER NOT NULL DEFAULT 0,
  "tax_paise" INTEGER NOT NULL DEFAULT 0,
  "cgst_paise" INTEGER NOT NULL DEFAULT 0,
  "sgst_paise" INTEGER NOT NULL DEFAULT 0,
  "igst_paise" INTEGER NOT NULL DEFAULT 0,
  "line_total_paise" INTEGER NOT NULL,

  CONSTRAINT "order_items_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "order_items_qty_amounts_check" CHECK (
    "quantity" > 0 AND
    "mrp_paise_snapshot" >= 0 AND
    "unit_price_paise_snapshot" >= 0 AND
    "line_subtotal_paise" >= 0 AND
    "discount_paise" >= 0 AND
    "taxable_paise" >= 0 AND
    "tax_paise" >= 0 AND
    "line_total_paise" >= 0
  ),
  CONSTRAINT "order_items_order_id_fkey"
    FOREIGN KEY ("order_id") REFERENCES "orders"("id")
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "order_items_product_id_fkey"
    FOREIGN KEY ("product_id") REFERENCES "products"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "order_items_variant_id_fkey"
    FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "order_items_order_id_idx" ON "order_items"("order_id");
CREATE INDEX "order_items_product_id_idx" ON "order_items"("product_id");
CREATE INDEX "order_items_variant_id_idx" ON "order_items"("variant_id");

-- 6. Payments
CREATE TABLE "payments" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "order_id" UUID NOT NULL,
  "attempt_number" INTEGER NOT NULL DEFAULT 1,
  "provider" "PaymentMethod" NOT NULL,
  "provider_order_id" VARCHAR(128),
  "provider_payment_id" VARCHAR(128),
  "provider_signature" VARCHAR(255),
  "amount_paise" INTEGER NOT NULL,
  "currency" CHAR(3) NOT NULL DEFAULT 'INR',
  "status" "PaymentAttemptStatus" NOT NULL,
  "failure_code" VARCHAR(64),
  "failure_reason" TEXT,
  "captured_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "payments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "payments_provider_order_id_key" UNIQUE ("provider_order_id"),
  CONSTRAINT "payments_provider_payment_id_key" UNIQUE ("provider_payment_id"),
  CONSTRAINT "payments_amount_check" CHECK ("amount_paise" >= 0 AND "attempt_number" >= 1),
  CONSTRAINT "payments_order_id_fkey"
    FOREIGN KEY ("order_id") REFERENCES "orders"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "payments_order_id_created_at_idx" ON "payments"("order_id", "created_at" DESC);

-- 7. Payment Webhook Events (Persistent Deduplication)
CREATE TABLE "payment_events" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "payment_id" UUID,
  "order_id" UUID,
  "provider" VARCHAR(32) NOT NULL,
  "provider_event_id" VARCHAR(128) NOT NULL,
  "event_type" VARCHAR(80) NOT NULL,
  "signature_valid" BOOLEAN NOT NULL,
  "payload_sanitized" JSONB NOT NULL,
  "processed_at" TIMESTAMPTZ(6),
  "processing_error" TEXT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "payment_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "payment_events_provider_event_id_key" UNIQUE ("provider_event_id"),
  CONSTRAINT "payment_events_payment_id_fkey"
    FOREIGN KEY ("payment_id") REFERENCES "payments"("id")
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "payment_events_order_id_fkey"
    FOREIGN KEY ("order_id") REFERENCES "orders"("id")
    ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "payment_events_order_id_created_at_idx" ON "payment_events"("order_id", "created_at" DESC);
CREATE INDEX "payment_events_event_type_created_at_idx" ON "payment_events"("event_type", "created_at" DESC);

-- 8. Refunds (Separate Ledger Records with Idempotency)
CREATE TABLE "refunds" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "order_id" UUID NOT NULL,
  "payment_id" UUID NOT NULL,
  "idempotency_key" VARCHAR(128) NOT NULL,
  "amount_paise" INTEGER NOT NULL,
  "reason" TEXT NOT NULL,
  "provider_refund_id" VARCHAR(128),
  "status" "RefundStatus" NOT NULL DEFAULT 'REQUESTED',
  "is_manual_record" BOOLEAN NOT NULL DEFAULT true,
  "requested_by_id" UUID,
  "processed_by_id" UUID,
  "requested_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "processed_at" TIMESTAMPTZ(6),
  "notes" TEXT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "refunds_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "refunds_idempotency_key_key" UNIQUE ("idempotency_key"),
  CONSTRAINT "refunds_provider_refund_id_key" UNIQUE ("provider_refund_id"),
  CONSTRAINT "refunds_amount_positive_check" CHECK ("amount_paise" > 0),
  CONSTRAINT "refunds_order_id_fkey"
    FOREIGN KEY ("order_id") REFERENCES "orders"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "refunds_payment_id_fkey"
    FOREIGN KEY ("payment_id") REFERENCES "payments"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "refunds_requested_by_id_fkey"
    FOREIGN KEY ("requested_by_id") REFERENCES "users"("id")
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "refunds_processed_by_id_fkey"
    FOREIGN KEY ("processed_by_id") REFERENCES "users"("id")
    ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "refunds_order_id_created_at_idx" ON "refunds"("order_id", "created_at" DESC);
CREATE INDEX "refunds_payment_id_idx" ON "refunds"("payment_id");

-- 9. Immutable Invoices
CREATE TABLE "invoices" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "order_id" UUID NOT NULL,
  "invoice_number" VARCHAR(48) NOT NULL,
  "is_test_preview" BOOLEAN NOT NULL DEFAULT true,
  "seller_snapshot" JSONB NOT NULL,
  "billing_snapshot" JSONB NOT NULL,
  "shipping_snapshot" JSONB NOT NULL,
  "items_snapshot" JSONB NOT NULL,
  "totals_snapshot" JSONB NOT NULL,
  "issued_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "invoices_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "invoices_order_id_key" UNIQUE ("order_id"),
  CONSTRAINT "invoices_invoice_number_key" UNIQUE ("invoice_number"),
  CONSTRAINT "invoices_order_id_fkey"
    FOREIGN KEY ("order_id") REFERENCES "orders"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "invoices_issued_at_idx" ON "invoices"("issued_at" DESC);

-- 10. Stock Reservations
CREATE TABLE "stock_reservations" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "order_id" UUID NOT NULL,
  "variant_id" UUID NOT NULL,
  "quantity" INTEGER NOT NULL,
  "status" "StockReservationStatus" NOT NULL DEFAULT 'ACTIVE',
  "expires_at" TIMESTAMPTZ(6) NOT NULL,
  "resolved_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "stock_reservations_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "stock_reservations_order_id_variant_id_key" UNIQUE ("order_id", "variant_id"),
  CONSTRAINT "stock_reservations_qty_positive_check" CHECK ("quantity" > 0),
  CONSTRAINT "stock_reservations_order_id_fkey"
    FOREIGN KEY ("order_id") REFERENCES "orders"("id")
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "stock_reservations_variant_id_fkey"
    FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "stock_reservations_status_expires_at_idx" ON "stock_reservations"("status", "expires_at");
CREATE INDEX "stock_reservations_variant_id_status_idx" ON "stock_reservations"("variant_id", "status");

-- 11. Order Status History
CREATE TABLE "order_status_history" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "order_id" UUID NOT NULL,
  "from_status" VARCHAR(40),
  "to_status" VARCHAR(40) NOT NULL,
  "actor_user_id" UUID,
  "actor_type" "ActorType" NOT NULL,
  "courier_name" VARCHAR(120),
  "tracking_number" VARCHAR(120),
  "note" TEXT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "order_status_history_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "order_status_history_order_id_fkey"
    FOREIGN KEY ("order_id") REFERENCES "orders"("id")
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "order_status_history_actor_user_id_fkey"
    FOREIGN KEY ("actor_user_id") REFERENCES "users"("id")
    ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "order_status_history_order_id_created_at_idx" ON "order_status_history"("order_id", "created_at" ASC);

-- 12. Coupon Redemptions
CREATE TABLE "coupon_redemptions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "coupon_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "order_id" UUID NOT NULL,
  "discount_paise" INTEGER NOT NULL,
  "status" "CouponRedemptionStatus" NOT NULL DEFAULT 'APPLIED',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "coupon_redemptions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "coupon_redemptions_order_id_key" UNIQUE ("order_id"),
  CONSTRAINT "coupon_redemptions_discount_nonnegative_check" CHECK ("discount_paise" >= 0),
  CONSTRAINT "coupon_redemptions_coupon_id_fkey"
    FOREIGN KEY ("coupon_id") REFERENCES "coupons"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "coupon_redemptions_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "coupon_redemptions_order_id_fkey"
    FOREIGN KEY ("order_id") REFERENCES "orders"("id")
    ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "coupon_redemptions_coupon_id_user_id_status_idx" ON "coupon_redemptions"("coupon_id", "user_id", "status");

-- 13. Order Cancellation & Return Requests
CREATE TABLE "order_requests" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "order_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "request_type" "OrderRequestType" NOT NULL,
  "reason" TEXT NOT NULL,
  "status" "OrderRequestStatus" NOT NULL DEFAULT 'PENDING',
  "admin_decision_note" TEXT,
  "restock_approved" BOOLEAN NOT NULL DEFAULT false,
  "restocked_at" TIMESTAMPTZ(6),
  "reviewed_by_id" UUID,
  "reviewed_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "order_requests_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "order_requests_order_id_fkey"
    FOREIGN KEY ("order_id") REFERENCES "orders"("id")
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "order_requests_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "order_requests_reviewed_by_id_fkey"
    FOREIGN KEY ("reviewed_by_id") REFERENCES "users"("id")
    ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "order_requests_order_id_request_type_idx" ON "order_requests"("order_id", "request_type");
CREATE INDEX "order_requests_status_created_at_idx" ON "order_requests"("status", "created_at" DESC);

-- 14. Verified-Purchase Product Reviews
CREATE TABLE "reviews" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "product_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "order_id" UUID NOT NULL,
  "rating" INTEGER NOT NULL,
  "title" VARCHAR(160),
  "body" TEXT NOT NULL,
  "status" "ReviewStatus" NOT NULL DEFAULT 'PENDING',
  "moderation_reason" VARCHAR(255),
  "moderated_by_id" UUID,
  "moderated_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "reviews_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "reviews_user_id_product_id_order_id_key" UNIQUE ("user_id", "product_id", "order_id"),
  CONSTRAINT "reviews_rating_range_check" CHECK ("rating" >= 1 AND "rating" <= 5),
  CONSTRAINT "reviews_product_id_fkey"
    FOREIGN KEY ("product_id") REFERENCES "products"("id")
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "reviews_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id")
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "reviews_order_id_fkey"
    FOREIGN KEY ("order_id") REFERENCES "orders"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "reviews_moderated_by_id_fkey"
    FOREIGN KEY ("moderated_by_id") REFERENCES "users"("id")
    ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "reviews_product_id_status_created_at_idx" ON "reviews"("product_id", "status", "created_at" DESC);
CREATE INDEX "reviews_status_created_at_idx" ON "reviews"("status", "created_at" DESC);

-- 15. Deduplicated Transactional Notification Outbox / Event Ledger
CREATE TABLE "notification_events" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "dedupe_key" VARCHAR(180) NOT NULL,
  "order_id" UUID,
  "recipient_email" VARCHAR(255) NOT NULL,
  "event_type" VARCHAR(64) NOT NULL,
  "status" "NotificationStatus" NOT NULL DEFAULT 'PENDING',
  "driver" VARCHAR(32),
  "message_id" VARCHAR(160),
  "error_message" TEXT,
  "sent_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "notification_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "notification_events_dedupe_key_key" UNIQUE ("dedupe_key"),
  CONSTRAINT "notification_events_order_id_fkey"
    FOREIGN KEY ("order_id") REFERENCES "orders"("id")
    ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "notification_events_order_id_created_at_idx" ON "notification_events"("order_id", "created_at" DESC);
