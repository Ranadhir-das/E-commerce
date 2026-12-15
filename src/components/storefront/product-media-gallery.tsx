"use client";

import { useState, type ReactNode } from "react";
import Image from "next/image";
import { FALLBACK_PRODUCT_IMAGE_URL } from "@/lib/media-url";
import type { ProductImageDTO } from "@/types/storefront";

export interface ProductMediaGalleryProps {
  title: string;
  images: ProductImageDTO[];
  /**
   * Modular extension slot allowing a lazy-loaded interactive 3D/360 viewer
   * to plug into the media frame in a later visual refinement phase without
   * rewriting the Product Detail Page layout.
   */
  interactiveViewerSlot?: ReactNode;
}

export function ProductMediaGallery({
  title,
  images,
  interactiveViewerSlot,
}: ProductMediaGalleryProps) {
  const safeImages: ProductImageDTO[] =
    images.length > 0
      ? images
      : [
          {
            id: "fallback",
            url: FALLBACK_PRODUCT_IMAGE_URL,
            altText: title,
            width: 800,
            height: 800,
            isPrimary: true,
            sortOrder: 0,
          },
        ];

  const [selectedIndex, setSelectedIndex] = useState(0);
  const active = safeImages[selectedIndex] ?? safeImages[0]!;

  return (
    <div className="space-y-3.5" data-testid="product-media-gallery">
      {/* Main Media Frame */}
      <div className="relative aspect-square overflow-hidden rounded-[12px] border border-[#E4DCC8] bg-[#F2ECE0]">
        {interactiveViewerSlot ?? (
          <Image
            src={active.url}
            alt={active.altText}
            width={active.width ?? 800}
            height={active.height ?? 800}
            unoptimized={active.url.endsWith(".svg")}
            priority
            sizes="(max-width: 1024px) 100vw, 50vw"
            className="h-full w-full object-cover"
          />
        )}
      </div>

      {/* Thumbnails (when multiple images exist) */}
      {safeImages.length > 1 && (
        <div
          className="flex gap-2.5 overflow-x-auto pb-1"
          role="list"
          aria-label="Product gallery thumbnails"
        >
          {safeImages.map((img, idx) => {
            const isSelected = idx === selectedIndex;
            return (
              <button
                key={img.id}
                type="button"
                onClick={() => setSelectedIndex(idx)}
                aria-label={`View image ${idx + 1} of ${safeImages.length}: ${img.altText}`}
                aria-current={isSelected ? "true" : undefined}
                className={`h-20 w-20 shrink-0 overflow-hidden rounded-[8px] border-2 bg-[#F2ECE0] transition-colors cursor-pointer ${
                  isSelected
                    ? "border-[#12372A]"
                    : "border-[#E4DCC8] opacity-80 hover:opacity-100 hover:border-[#C6A15B]"
                }`}
              >
                <Image
                  src={img.url}
                  alt={img.altText}
                  width={120}
                  height={120}
                  unoptimized={img.url.endsWith(".svg")}
                  className="h-full w-full object-cover"
                />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
