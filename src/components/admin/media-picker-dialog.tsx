"use client";

import { useEffect, useState } from "react";
import { Check, Upload } from "lucide-react";
import { AccessibleDialog } from "@/components/ui/dialog";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { TextInput } from "@/components/ui/form-controls";
import { AdminApiError, adminFetch } from "@/lib/admin-api";

export interface MediaAssetItem {
  id: string;
  storageKey: string;
  publicUrl: string;
  originalFilename: string | null;
  mimeType: string;
  byteSize: number;
  width: number;
  height: number;
  altText: string | null;
  createdAt: string;
}

export function MediaPickerDialog({
  open,
  onClose,
  onSelect,
}: {
  open: boolean;
  onClose: () => void;
  onSelect: (asset: MediaAssetItem) => void;
}) {
  const [assets, setAssets] = useState<MediaAssetItem[]>([]);
  const [loadedOnce, setLoadedOnce] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [altText, setAltText] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    adminFetch<{ items: MediaAssetItem[] }>("/api/v1/admin/media?limit=48")
      .then((data) => {
        if (!cancelled) {
          setAssets(data.items);
          setError(null);
          setLoadedOnce(true);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load media library.");
          setLoadedOnce(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  const loading = open && !loadedOnce;

  async function handleUpload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      if (altText.trim()) {
        formData.append("altText", altText.trim());
      }
      const data = await adminFetch<{ asset: MediaAssetItem }>("/api/v1/admin/media", {
        method: "POST",
        body: formData,
      });
      setAssets((prev) => [data.asset, ...prev]);
      setAltText("");
      onSelect(data.asset);
      onClose();
    } catch (err) {
      setError(
        err instanceof AdminApiError ? err.message : "Image upload failed.",
      );
    } finally {
      setUploading(false);
      event.target.value = "";
    }
  }

  return (
    <AccessibleDialog
      open={open}
      onClose={onClose}
      title="Select or Upload Image"
      description="Upload JPEG, PNG, or WebP images (up to 5 MB). Images are verified, stripped of EXIF metadata, and converted to WebP."
    >
      <div className="space-y-4">
        {error && <Alert variant="error">{error}</Alert>}

        <div className="rounded-[6px] border border-[#DFD5BC] bg-white p-3.5 space-y-3">
          <TextInput
            label="Alt text for new upload (recommended)"
            placeholder="e.g., SASA Ayurveda herbal pack front view"
            value={altText}
            onChange={(e) => setAltText(e.target.value)}
          />
          <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-[6px] border border-[#12372A] bg-[#12372A] px-4 py-2 text-sm font-medium text-[#FAF7EF] hover:bg-[#0D291F]">
            <Upload className="h-4 w-4" aria-hidden="true" />
            <span>{uploading ? "Processing upload…" : "Upload New Image"}</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleUpload}
              disabled={uploading}
              className="sr-only"
            />
          </label>
        </div>

        {loading ? (
          <p className="py-6 text-center text-sm text-[#525951]">Loading media library…</p>
        ) : assets.length === 0 ? (
          <p className="py-6 text-center text-sm text-[#525951]">
            No uploaded assets yet. Upload an image above to begin.
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {assets.map((asset) => (
              <button
                key={asset.id}
                type="button"
                onClick={() => {
                  onSelect(asset);
                  onClose();
                }}
                className="group overflow-hidden rounded-[6px] border border-[#DFD5BC] bg-white text-left hover:border-[#12372A] cursor-pointer"
              >
                <div className="aspect-square overflow-hidden bg-[#F4EFDF]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={asset.publicUrl}
                    alt={asset.altText || asset.originalFilename || "Uploaded asset"}
                    className="h-full w-full object-cover transition-transform group-hover:scale-105"
                  />
                </div>
                <div className="p-2">
                  <p className="truncate text-xs font-medium text-[#202820]">
                    {asset.altText || asset.originalFilename || "Image"}
                  </p>
                  <p className="flex items-center justify-between text-[0.6875rem] text-[#525951]">
                    <span>
                      {asset.width}×{asset.height}
                    </span>
                    <span className="inline-flex items-center gap-0.5 text-[#12372A]">
                      <Check className="h-3 w-3" aria-hidden="true" />
                      Use
                    </span>
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}

        <div className="flex justify-end pt-2">
          <Button variant="secondary" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </AccessibleDialog>
  );
}
