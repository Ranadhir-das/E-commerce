import type {
  ActorType,
  OrderFulfilmentStatus,
  OrderPaymentStatus,
  OrderReconciliationStatus,
  OrderRequestStatus,
  OrderRequestType,
  PaymentAttemptStatus,
  PaymentMethod,
  RefundStatus,
  ReviewStatus,
  TaxMode,
} from "@/generated/prisma/client";

export interface AddressSnapshotDTO {
  recipientName: string;
  phone: string;
  line1: string;
  line2: string | null;
  landmark: string | null;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  label: string | null;
}

export interface CommerceRulesDTO {
  storeName: string;
  legalEntityName: string;
  contactPhone: string;
  contactEmail: string;
  contactAddress: string;
  sellerStateCode: string | null;
  sellerState: string;
  gstin: string | null;
  taxMode: TaxMode;
  defaultGstRateBps: number;
  invoicePrefix: string;
  flatShippingPaise: number;
  freeShippingThresholdPaise: number;
  codEnabled: boolean;
  codMinOrderPaise: number;
  codMaxOrderPaise: number | null;
  codFeePaise: number;
  serviceableStates: string[];
  serviceablePinPrefixes: string[];
  cancellationWindowHours: number;
  returnWindowDays: number;
  commerceRulesVerified: boolean;
  displayTimezone: string;
}

export interface CheckoutQuoteLineDTO {
  cartItemId: string;
  productId: string;
  productSlug: string;
  productTitle: string;
  variantId: string;
  sku: string;
  packLabel: string;
  imageUrl: string | null;
  hsnCode: string | null;
  gstRateBps: number;
  mrpPaise: number;
  unitPricePaise: number;
  quantity: number;
  availableStock: number;
  lineSubtotalPaise: number;
  discountPaise: number;
  taxablePaise: number;
  taxPaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  lineTotalPaise: number;
}

export interface CheckoutQuoteDTO {
  items: CheckoutQuoteLineDTO[];
  itemCount: number;
  address: AddressSnapshotDTO | null;
  addressId: string | null;
  billingAddress: AddressSnapshotDTO | null;
  billingAddressId: string | null;
  paymentMethod: PaymentMethod;
  serviceable: boolean;
  serviceabilityMessage: string | null;
  codEligible: boolean;
  codIneligibleReason: string | null;
  appliedCoupon: {
    code: string;
    description: string | null;
    discountPaise: number;
    valid: boolean;
    notice: string | null;
  } | null;
  totals: {
    mrpSubtotalPaise: number;
    subtotalPaise: number;
    productSavingsPaise: number;
    discountPaise: number;
    shippingPaise: number;
    codFeePaise: number;
    taxablePaise: number;
    taxPaise: number;
    cgstPaise: number;
    sgstPaise: number;
    igstPaise: number;
    taxMode: TaxMode;
    isIntrastate: boolean;
    totalPaise: number;
  };
  freeShippingThresholdPaise: number;
  commerceRulesVerified: boolean;
  canPlaceOrder: boolean;
  blockingReasons: string[];
}

export interface OrderItemDTO {
  id: string;
  productId: string;
  variantId: string;
  skuSnapshot: string;
  productTitleSnapshot: string;
  packLabelSnapshot: string;
  imageUrlSnapshot: string | null;
  hsnCodeSnapshot: string | null;
  gstRateBpsSnapshot: number;
  mrpPaiseSnapshot: number;
  unitPricePaiseSnapshot: number;
  quantity: number;
  lineSubtotalPaise: number;
  discountPaise: number;
  taxablePaise: number;
  taxPaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  lineTotalPaise: number;
}

export interface PaymentAttemptDTO {
  id: string;
  attemptNumber: number;
  provider: PaymentMethod;
  providerOrderId: string | null;
  providerPaymentId: string | null;
  amountPaise: number;
  currency: string;
  status: PaymentAttemptStatus;
  failureCode: string | null;
  failureReason: string | null;
  capturedAt: string | null;
  createdAt: string;
}

export interface RefundDTO {
  id: string;
  orderId: string;
  paymentId: string;
  idempotencyKey: string;
  amountPaise: number;
  reason: string;
  providerRefundId: string | null;
  status: RefundStatus;
  isManualRecord: boolean;
  requestedAt: string;
  processedAt: string | null;
  notes: string | null;
}

export interface OrderStatusHistoryDTO {
  id: string;
  fromStatus: string | null;
  toStatus: string;
  actorType: ActorType;
  courierName: string | null;
  trackingNumber: string | null;
  note: string | null;
  createdAt: string;
}

export interface OrderRequestDTO {
  id: string;
  orderId: string;
  requestType: OrderRequestType;
  reason: string;
  status: OrderRequestStatus;
  adminDecisionNote: string | null;
  restockApproved: boolean;
  restockedAt: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

export interface OrderSummaryDTO {
  id: string;
  orderNumber: string;
  paymentMethod: PaymentMethod;
  paymentStatus: OrderPaymentStatus;
  fulfilmentStatus: OrderFulfilmentStatus;
  reconciliationStatus: OrderReconciliationStatus;
  totalPaise: number;
  itemCount: number;
  firstItemTitle: string;
  firstItemImageUrl: string | null;
  placedAt: string;
  deliveredAt: string | null;
  hasInvoice: boolean;
  customerName?: string;
  customerEmail?: string;
}

export interface OrderDetailDTO {
  id: string;
  orderNumber: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string | null;
  paymentMethod: PaymentMethod;
  paymentStatus: OrderPaymentStatus;
  fulfilmentStatus: OrderFulfilmentStatus;
  reconciliationStatus: OrderReconciliationStatus;
  currency: string;
  subtotalPaise: number;
  discountPaise: number;
  shippingPaise: number;
  codFeePaise: number;
  taxablePaise: number;
  taxPaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  taxMode: TaxMode;
  totalPaise: number;
  couponCodeSnapshot: string | null;
  shippingAddress: AddressSnapshotDTO;
  billingAddress: AddressSnapshotDTO;
  courierName: string | null;
  trackingNumber: string | null;
  trackingUrl: string | null;
  estimatedDeliveryDate: string | null;
  shipmentNotes: string | null;
  adminNotes?: string | null;
  cancellationReason: string | null;
  codCollectedAt: string | null;
  placedAt: string;
  confirmedAt: string | null;
  packedAt: string | null;
  shippedAt: string | null;
  outForDeliveryAt: string | null;
  deliveredAt: string | null;
  cancelledAt: string | null;
  returnedAt: string | null;
  reservationExpiresAt: string | null;
  items: OrderItemDTO[];
  payments: PaymentAttemptDTO[];
  refunds: RefundDTO[];
  requests: OrderRequestDTO[];
  statusHistory: OrderStatusHistoryDTO[];
  invoice: {
    id: string;
    invoiceNumber: string;
    isTestPreview: boolean;
    issuedAt: string;
  } | null;
  canCustomerCancel: boolean;
  canCustomerRequestReturn: boolean;
  canRetryPayment: boolean;
  eligibleReviewProductIds: string[];
}

export interface ProductReviewDTO {
  id: string;
  productId: string;
  reviewerName: string;
  rating: number;
  title: string | null;
  body: string;
  verifiedPurchase: true;
  createdAt: string;
}

export interface ProductReviewsSummaryDTO {
  averageRating: number | null;
  reviewCount: number;
  reviews: ProductReviewDTO[];
}

export interface AdminReviewDTO {
  id: string;
  productId: string;
  productTitle: string;
  productSlug: string;
  orderId: string;
  orderNumber: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  rating: number;
  title: string | null;
  body: string;
  status: ReviewStatus;
  moderationReason: string | null;
  moderatedAt: string | null;
  createdAt: string;
}

export interface SalesReportDTO {
  range: {
    from: string;
    to: string;
    timezone: string;
  };
  kpis: {
    totalOrders: number;
    confirmedOrders: number;
    pendingPaymentOrders: number;
    deliveredOrders: number;
    cancelledOrders: number;
    returnedOrders: number;
    needsReviewOrders: number;
    grossOrderValuePaise: number;
    capturedOnlinePaise: number;
    collectedCodPaise: number;
    pendingCodPaise: number;
    completedRefundsPaise: number;
    netCollectedRevenuePaise: number;
  };
  statusBreakdown: Array<{
    fulfilmentStatus: OrderFulfilmentStatus;
    orderCount: number;
    grossPaise: number;
  }>;
  paymentBreakdown: Array<{
    paymentMethod: PaymentMethod;
    paymentStatus: OrderPaymentStatus;
    orderCount: number;
    grossPaise: number;
  }>;
  topProducts: Array<{
    productId: string;
    productTitle: string;
    unitsSold: number;
    grossRevenuePaise: number;
  }>;
  lowStockCount: number;
  outOfStockCount: number;
}
