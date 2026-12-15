import { Leaf } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { calculateDiscountPercent, formatInrFromPaise } from "@/lib/money";

export interface ProductCardData {
  slug: string;
  title: string;
  titleHi?: string;
  categoryName: string;
  shortDescription: string;
  mrpPaise: number;
  sellingPricePaise: number;
  packLabel: string;
  statusNote?: string;
  isPreviewPlaceholder?: boolean;
  href?: string;
}

export function ProductCard({
  product,
  onPreviewAction,
}: {
  product: ProductCardData;
  onPreviewAction?: () => void;
}) {
  const discountPct = calculateDiscountPercent(
    product.mrpPaise,
    product.sellingPricePaise,
  );

  return (
    <article className="flex flex-col overflow-hidden rounded-[8px] border border-[#E4DCC8] bg-white shadow-[0_1px_2px_rgba(41,45,40,0.04)]">
      {/* Product Visual Frame — Development Placeholder when real studio photography is pending */}
      <div className="relative flex aspect-[4/3] flex-col items-center justify-center border-b border-[#E4DCC8] bg-[#F4EFDF] px-6 py-8 text-center">
        <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
          <Badge tone="herbal">{product.categoryName}</Badge>
          {discountPct > 0 && <Badge tone="gold">{discountPct}% OFF</Badge>}
        </div>

        <div className="flex h-20 w-20 items-center justify-center rounded-full border border-[#C4A05D] bg-[#FBF9F4] text-[#204A35]">
          <Leaf className="h-9 w-9" aria-hidden="true" />
        </div>
        <p className="mt-4 text-xs font-semibold uppercase tracking-[0.14em] text-[#73571E]">
          Development Placeholder Artwork
        </p>
        <p className="mt-1 max-w-xs text-xs text-[#525951]">
          Awaiting client-approved studio product photography (legacy AI box art excluded).
        </p>
      </div>

      {/* Product Metadata */}
      <div className="flex flex-1 flex-col p-5 sm:p-6">
        <p className="text-xs font-medium uppercase tracking-[0.12em] text-[#485A30]">
          {product.packLabel}
        </p>
        <h3 className="mt-1.5 text-xl font-semibold text-[#292D28]">
          {product.title}
        </h3>
        {product.titleHi && (
          <p lang="hi" className="mt-0.5 text-sm text-[#525951]">
            {product.titleHi}
          </p>
        )}
        <p className="mt-2.5 text-sm leading-relaxed text-[#525951]">
          {product.shortDescription}
        </p>

        {product.statusNote && (
          <p className="mt-3 rounded-[4px] border border-[#E4DCC8] bg-[#FBF9F4] px-3 py-2 text-xs text-[#525951]">
            {product.statusNote}
          </p>
        )}

        <div className="mt-auto pt-5">
          <div className="flex items-baseline gap-2.5 border-t border-[#E4DCC8] pt-4">
            <span className="text-xl font-semibold text-[#204A35]">
              {formatInrFromPaise(product.sellingPricePaise)}
            </span>
            {product.mrpPaise > product.sellingPricePaise && (
              <span className="text-sm text-[#525951] line-through">
                MRP {formatInrFromPaise(product.mrpPaise)}
              </span>
            )}
          </div>

          <div className="mt-4 flex flex-wrap gap-2.5">
            {onPreviewAction ? (
              <Button variant="primary" size="md" onClick={onPreviewAction} className="flex-1">
                Inspect Gate C Preview
              </Button>
            ) : (
              <ButtonLink
                href={product.href ?? "/#featured-product"}
                variant="primary"
                size="md"
                className="flex-1"
              >
                View Product Preview
              </ButtonLink>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
