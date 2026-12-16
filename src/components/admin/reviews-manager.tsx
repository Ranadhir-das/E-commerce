"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, Star, Trash2, X } from "lucide-react";
import { AdminPanel } from "@/components/admin/admin-primitives";
import { Alert } from "@/components/ui/alert";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AdminApiError, adminFetch, formatAdminDateTime } from "@/lib/admin-api";
import type { AdminReviewDTO } from "@/types/commerce";

interface ReviewsManagerProps {
  initialItems: AdminReviewDTO[];
  initialPagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

function reviewTone(status: string): BadgeTone {
  switch (status) {
    case "APPROVED":
      return "herbal";
    case "REJECTED":
      return "danger";
    case "ARCHIVED":
      return "neutral";
    default:
      return "gold";
  }
}

export function ReviewsManager({
  initialItems,
  initialPagination,
}: ReviewsManagerProps) {
  const [items, setItems] = useState(initialItems);
  const [pagination, setPagination] = useState(initialPagination);
  const [statusFilter, setStatusFilter] = useState("");
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  async function loadReviews(nextPage = 1) {
    setLoading(true);
    setFeedback(null);
    try {
      const params = new URLSearchParams({
        page: String(nextPage),
        limit: "20",
      });
      if (statusFilter) params.set("status", statusFilter);
      if (q.trim()) params.set("q", q.trim());

      const data = await adminFetch<{
        items: AdminReviewDTO[];
        pagination: ReviewsManagerProps["initialPagination"];
      }>(`/api/v1/admin/reviews?${params.toString()}`);
      setItems(data.items);
      setPagination(data.pagination);
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof AdminApiError ? err.message : "Failed to load reviews.",
      });
    } finally {
      setLoading(false);
    }
  }

  async function moderate(
    reviewId: string,
    status: "APPROVED" | "REJECTED" | "ARCHIVED",
  ) {
    setBusyId(reviewId);
    setFeedback(null);
    try {
      const res = await adminFetch<{ review: AdminReviewDTO }>(
        `/api/v1/admin/reviews/${encodeURIComponent(reviewId)}`,
        {
          method: "PATCH",
          body: JSON.stringify({
            status,
            moderationReason:
              status === "APPROVED"
                ? "Verified authentic customer review approved for public display."
                : status === "REJECTED"
                  ? "Rejected during moderation."
                  : "Archived by moderator.",
          }),
        },
      );
      setItems((prev) =>
        prev.map((item) => (item.id === reviewId ? res.review : item)),
      );
      setFeedback({
        type: "success",
        text: `Review updated to ${status}. Original customer text and rating remain unaltered.`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof AdminApiError ? err.message : "Failed to moderate review.",
      });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-5" data-testid="admin-reviews-manager">
      <AdminPanel title="Filter Reviews">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            loadReviews(1);
          }}
          className="flex flex-wrap gap-3"
        >
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search product, customer, order #, or review text..."
            className="min-h-11 flex-1 min-w-[220px] rounded-[6px] border border-[#6F776E] bg-white px-3 text-sm"
          />
          <select
            aria-label="Filter by moderation status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="min-h-11 rounded-[6px] border border-[#6F776E] bg-white px-3 text-sm"
          >
            <option value="">All Statuses</option>
            <option value="PENDING">Pending Moderation</option>
            <option value="APPROVED">Approved</option>
            <option value="REJECTED">Rejected</option>
            <option value="ARCHIVED">Archived</option>
          </select>
          <Button type="submit" variant="primary" size="md" loading={loading}>
            Filter
          </Button>
        </form>
      </AdminPanel>

      {feedback && <Alert variant={feedback.type}>{feedback.text}</Alert>}

      {items.length === 0 ? (
        <AdminPanel title="Review Queue">
          <p className="text-sm text-[#525951]">
            No verified-purchase reviews match your current filter.
          </p>
        </AdminPanel>
      ) : (
        <ul className="space-y-4">
          {items.map((review) => (
            <li
              key={review.id}
              data-testid={`admin-review-row-${review.id}`}
              className="rounded-[10px] border border-[#E4DCC8] bg-white p-5 space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EFE8D8] pb-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={reviewTone(review.status)}>{review.status}</Badge>
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-[#6D511A]">
                      <Star className="h-3.5 w-3.5" fill="currentColor" />
                      {review.rating} / 5
                    </span>
                    <Badge tone="forest">Verified Buyer</Badge>
                  </div>
                  <p className="mt-1.5 text-sm font-semibold text-[#12372A]">
                    <Link
                      href={`/products/${review.productSlug}`}
                      target="_blank"
                      className="hover:underline"
                    >
                      {review.productTitle}
                    </Link>
                  </p>
                  <p className="text-xs text-[#525951]">
                    By {review.customerName} ({review.customerEmail}) · Order{" "}
                    <Link
                      href={`/admin/orders/${review.orderId}`}
                      className="font-mono font-semibold text-[#12372A] hover:underline"
                    >
                      {review.orderNumber}
                    </Link>{" "}
                    · {formatAdminDateTime(review.createdAt)}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="primary"
                    disabled={busyId === review.id || review.status === "APPROVED"}
                    onClick={() => moderate(review.id, "APPROVED")}
                    data-testid={`approve-review-${review.id}`}
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    Approve
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="danger"
                    disabled={busyId === review.id || review.status === "REJECTED"}
                    onClick={() => moderate(review.id, "REJECTED")}
                    data-testid={`reject-review-${review.id}`}
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                    Reject
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={busyId === review.id || review.status === "ARCHIVED"}
                    onClick={() => moderate(review.id, "ARCHIVED")}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Archive
                  </Button>
                </div>
              </div>

              {review.title && (
                <p className="text-sm font-semibold text-[#202820]">{review.title}</p>
              )}
              <p className="text-sm leading-relaxed text-[#202820] whitespace-pre-line">
                {review.body}
              </p>
              {review.moderationReason && (
                <p className="text-xs text-[#525951]">
                  Moderation note: {review.moderationReason}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}

      {pagination.totalPages > 1 && (
        <div className="flex items-center justify-between text-sm">
          <span className="text-[#525951]">
            Page {pagination.page} of {pagination.totalPages} ({pagination.total} reviews)
          </span>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={pagination.page <= 1 || loading}
              onClick={() => loadReviews(pagination.page - 1)}
            >
              Previous
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={pagination.page >= pagination.totalPages || loading}
              onClick={() => loadReviews(pagination.page + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
