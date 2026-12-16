"use client";

import { useState } from "react";
import { Copy, Check, Trash2, Upload } from "lucide-react";
import { AdminConfirmDialog } from "@/components/admin/admin-shell-client";
import { AdminPanel } from "@/components/admin/admin-primitives";
import type { MediaAssetItem } from "@/components/admin/media-picker-dialog";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { TextInput } from "@/components/ui/form-controls";
import { AdminApiError, adminFetch, formatAdminDateTime } from "@/lib/admin-api";

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function MediaLibraryManager({
  initialAssets,
}: {
  initialAssets: MediaAssetItem[];
}) {
  const [assets, setAssets] = useState<MediaAssetItem[]>(initialAssets);
  const [altText, setAltText] = useState("");
  const [uploading, setUploading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<MediaAssetItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null,
  );

  async function handleFileSelect(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setFeedback(null);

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
      setFeedback({
        type: "success",
        text: `Uploaded and optimized to WebP (${data.asset.width}×${data.asset.height}, ${formatBytes(data.asset.byteSize)}).`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof AdminApiError ? err.message : "Image upload failed.",
      });
    } finally {
      setUploading(false);
      event.target.value = "";
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setFeedback(null);
    try {
      await adminFetch(`/api/v1/admin/media/${deleteTarget.id}`, {
        method: "DELETE",
      });
      setAssets((prev) => prev.filter((item) => item.id !== deleteTarget.id));
      setFeedback({ type: "success", text: "Media asset removed." });
      setDeleteTarget(null);
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof AdminApiError ? err.message : "Failed to remove media asset.",
      });
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  async function copyUrl(asset: MediaAssetItem) {
    try {
      await navigator.clipboard.writeText(asset.publicUrl);
      setCopiedId(asset.id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      setFeedback({ type: "error", text: "Clipboard copy was blocked by the browser." });
    }
  }

  return (
    <div className="space-y-6">
      <AdminPanel title="Upload New Media Asset">
        {feedback && (
          <Alert variant={feedback.type} className="mb-4">
            {feedback.text}
          </Alert>
        )}

        <div className="grid gap-4 sm:grid-cols-12 sm:items-end">
          <div className="sm:col-span-7">
            <TextInput
              label="Descriptive Alt Text (optional)"
              placeholder="e.g., SASA Ayurveda herbal wellness bottle packaging"
              hint="JPEG, PNG, and WebP up to 5 MB (max 6000×6000 px). EXIF metadata is stripped automatically; SVG and executable files are rejected."
              value={altText}
              onChange={(e) => setAltText(e.target.value)}
            />
          </div>
          <div className="sm:col-span-5">
            <label className="inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-[6px] border border-[#12372A] bg-[#12372A] px-5 py-2.5 text-sm font-medium text-[#FAF7EF] hover:bg-[#0D291F]">
              <Upload className="h-4 w-4" aria-hidden="true" />
              <span>{uploading ? "Verifying & Converting…" : "Select Image to Upload"}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileSelect}
                disabled={uploading}
                data-testid="media-upload-input"
                className="sr-only"
              />
            </label>
          </div>
        </div>
      </AdminPanel>

      <AdminPanel title={`Stored Media Assets (${assets.length})`}>
        {assets.length === 0 ? (
          <p className="py-8 text-center text-sm text-[#525951]">
            No media files uploaded yet. Upload product photos, category banners, or article
            covers above.
          </p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {assets.map((asset) => (
              <article
                key={asset.id}
                className="overflow-hidden rounded-[8px] border border-[#E4DCC8] bg-[#FAF7EF]"
              >
                <div className="aspect-[4/3] overflow-hidden bg-[#F2ECE0]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={asset.publicUrl}
                    alt={asset.altText || asset.originalFilename || "Media asset"}
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="space-y-2 p-3">
                  <p className="truncate text-sm font-medium text-[#202820]">
                    {asset.altText || asset.originalFilename || "Untitled Image"}
                  </p>
                  <p className="text-xs text-[#525951]">
                    {asset.width}×{asset.height} · {formatBytes(asset.byteSize)} · WebP
                  </p>
                  <p className="text-[0.6875rem] text-[#525951]">
                    {formatAdminDateTime(asset.createdAt)}
                  </p>
                  <div className="flex items-center gap-2 pt-1">
                    <Button
                      variant="secondary"
                      size="sm"
                      className="flex-1"
                      onClick={() => void copyUrl(asset)}
                    >
                      {copiedId === asset.id ? (
                        <>
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          Copy URL
                        </>
                      )}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setDeleteTarget(asset)}
                      aria-label="Delete media asset"
                      className="text-[#8F1919] hover:bg-[#FDF0F0]"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </AdminPanel>

      <AdminConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Media Asset"
        description="Remove this uploaded image from persistent storage? Assets currently linked to products, categories, banners, or blog articles are protected from deletion."
        confirmLabel="Delete Asset"
      />
    </div>
  );
}
