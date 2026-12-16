import type { Metadata } from "next";
import { AdminPageHeader } from "@/components/admin/admin-primitives";
import { ReviewsManager } from "@/components/admin/reviews-manager";
import { defaultReviewService } from "@/server/services/review.service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Product Reviews",
};

export default async function AdminReviewsPage() {
  const initial = await defaultReviewService.listAdminReviews({
    page: 1,
    limit: 20,
  });

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Verified Product Reviews"
        subtitle="Moderate customer reviews submitted from delivered orders. Only approved reviews appear on public product pages."
      />
      <ReviewsManager
        initialItems={initial.items}
        initialPagination={initial.pagination}
      />
    </div>
  );
}
