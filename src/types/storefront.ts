export interface CategorySubNode {
  id: string;
  name: string;
  nameHi: string | null;
  slug: string;
  description: string | null;
  productCount: number;
}

export interface CategoryTreeNode extends CategorySubNode {
  parentId: string | null;
  children: CategorySubNode[];
}

export interface ProductImageDTO {
  id: string;
  url: string;
  altText: string;
  width: number | null;
  height: number | null;
  isPrimary: boolean;
  sortOrder: number;
}

export interface ProductVariantDTO {
  id: string;
  sku: string;
  packLabel: string;
  packLabelHi: string | null;
  isCombo: boolean;
  mrpPaise: number;
  pricePaise: number;
  discountPercent: number;
  availableStock: number;
  inStock: boolean;
  lowStock: boolean;
  weightGrams: number | null;
  sortOrder: number;
}

export interface ProductCardSummaryDTO {
  id: string;
  slug: string;
  title: string;
  titleHi: string | null;
  shortDescription: string | null;
  category: {
    id: string;
    name: string;
    nameHi: string | null;
    slug: string;
    parent: {
      id: string;
      name: string;
      slug: string;
    } | null;
  };
  primaryImage: ProductImageDTO | null;
  minPricePaise: number;
  matchedMrpPaise: number;
  maxDiscountPercent: number;
  defaultVariantId: string | null;
  defaultPackLabel: string | null;
  variantCount: number;
  hasCombo: boolean;
  inStock: boolean;
  totalAvailableStock: number;
  badges: string[];
  isFeatured: boolean;
  isSyntheticDemo: boolean;
}

export interface ProductDetailDTO extends ProductCardSummaryDTO {
  description: string;
  descriptionHi: string | null;
  ingredients: string | null;
  benefits: string | null;
  directionsForUse: string | null;
  precautions: string | null;
  licenceInfo: string | null;
  manufacturerDetails: string | null;
  disclaimer: string | null;
  attributes: Record<string, string>;
  metaTitle: string | null;
  metaDescription: string | null;
  images: ProductImageDTO[];
  variants: ProductVariantDTO[];
  relatedProducts: ProductCardSummaryDTO[];
}

export interface PaginatedProductsResult {
  items: ProductCardSummaryDTO[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface AppliedCouponDTO {
  code: string;
  description: string | null;
  discountType: "PERCENTAGE" | "FIXED";
  discountValue: number;
  discountPaise: number;
  valid: boolean;
  notice: string | null;
}

export interface CartItemDTO {
  id: string;
  variantId: string;
  productId: string;
  productSlug: string;
  productTitle: string;
  productTitleHi: string | null;
  packLabel: string;
  sku: string;
  isCombo: boolean;
  imageUrl: string | null;
  imageAlt: string;
  mrpPaise: number;
  unitPricePaise: number;
  discountPercent: number;
  quantity: number;
  lineMrpPaise: number;
  lineSubtotalPaise: number;
  availableStock: number;
  maxOrderableQuantity: number;
  isAvailable: boolean;
  availabilityMessage: string | null;
}

export interface CartSummaryDTO {
  cartId: string | null;
  isAuthenticated: boolean;
  items: CartItemDTO[];
  itemCount: number;
  uniqueItemCount: number;
  hasUnavailableItems: boolean;
  appliedCoupon: AppliedCouponDTO | null;
  totals: {
    mrpSubtotalPaise: number;
    subtotalPaise: number;
    productSavingsPaise: number;
    couponDiscountPaise: number;
    estimatedTotalPaise: number;
    shippingAndTaxNote: string;
  };
}

export interface CartMergeSummaryDTO {
  merged: boolean;
  mergedItemCount: number;
  cappedItems: string[];
  skippedUnavailable: string[];
  couponCarriedOver: string | null;
  couponDroppedReason: string | null;
}

export interface WishlistItemDTO {
  id: string;
  productId: string;
  productSlug: string;
  productTitle: string;
  productTitleHi: string | null;
  categoryName: string;
  imageUrl: string | null;
  imageAlt: string;
  preferredVariantId: string | null;
  selectedVariant: ProductVariantDTO | null;
  isAvailable: boolean;
  availabilityMessage: string | null;
  isSyntheticDemo: boolean;
  createdAt: string;
}
