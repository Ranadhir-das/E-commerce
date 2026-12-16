import { CheckCircle2, Star } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { ProductReviewsSummaryDTO } from "@/types/commerce";

interface ProductReviewsSectionProps {
  summary: ProductReviewsSummaryDTO;
}

export function ProductReviewsSection({ summary }: ProductReviewsSectionProps) {
  return (
    <section
      aria-labelledby="verified-reviews-heading"
      className="mt-14 border-t border-[#E4DCC8] pt-10"
      data-testid="product-reviews-section"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-[#426B45]">
            Verified Customer Feedback
          </p>
          <h2
            id="verified-reviews-heading"
            className="mt-1 font-serif text-2xl font-semibold text-[#12372A]"
          >
            Customer Reviews
          </h2>
        </div>

        {summary.reviewCount > 0 && summary.averageRating !== null && (
          <div className="flex items-center gap-2 rounded-full border border-[#DFD5BC] bg-white px-4 py-2">
            <Star
              className="h-4 w-4 text-[#8A6A28]"
              fill="currentColor"
              aria-hidden="true"
            />
            <span className="text-sm font-bold text-[#12372A]">
              {summary.averageRating.toFixed(1)} / 5
            </span>
            <span className="text-xs text-[#4F584F]">
              ({summary.reviewCount}{" "}
              {summary.reviewCount === 1 ? "verified review" : "verified reviews"})
            </span>
          </div>
        )}
      </div>

      {summary.reviews.length === 0 ? (
        <div className="mt-5 rounded-[12px] border border-[#E4DCC8] bg-white p-6 text-sm text-[#4F584F]">
          No approved reviews yet for this product. Customers with a delivered
          order can submit a verified review from their My Orders page.
        </div>
      ) : (
        <ul className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
          {summary.reviews.map((review) => (
            <li
              key={review.id}
              className="rounded-[12px] border border-[#E4DCC8] bg-white p-5 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div
                  className="flex items-center gap-0.5 text-[#8A6A28]"
                  aria-label={`${review.rating} out of 5 stars`}
                >
                  {[1, 2, 3, 4, 5].map((s) => (
                    <Star
                      key={s}
                      className="h-4 w-4"
                      fill={s <= review.rating ? "currentColor" : "none"}
                      aria-hidden="true"
                    />
                  ))}
                </div>
                <Badge tone="herbal">
                  <CheckCircle2 className="mr-1 h-3 w-3" aria-hidden="true" />
                  Verified Purchase
                </Badge>
              </div>
              {review.title && (
                <h3 className="text-sm font-semibold text-[#12372A]">
                  {review.title}
                </h3>
              )}
              <p className="text-sm leading-relaxed text-[#202820] whitespace-pre-line">
                {review.body}
              </p>
              <p className="text-xs text-[#525951]">
                {review.reviewerName} ·{" "}
                {new Date(review.createdAt).toLocaleDateString("en-IN", {
                  day: "2-digit",
                  month: "short",
                  year: "numeric",
                  timeZone: "Asia/Kolkata",
                })}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
