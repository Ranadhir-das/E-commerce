"use client";

import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Archive,
  CheckCircle2,
  ExternalLink,
  Image as ImageIcon,
  Layers,
  Pencil,
  Plus,
  Star,
  Trash2,
  XCircle,
} from "lucide-react";
import { AdminConfirmDialog } from "@/components/admin/admin-shell-client";
import { AdminPanel } from "@/components/admin/admin-primitives";
import { MediaPickerDialog } from "@/components/admin/media-picker-dialog";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SelectField, TextAreaField, TextInput } from "@/components/ui/form-controls";
import { ResponsiveTable, type TableColumn } from "@/components/ui/table";
import {
  AdminApiError,
  adminFetch,
  paiseToRupeeInput,
  rupeeInputToPaise,
  slugifyText,
} from "@/lib/admin-api";
import { formatInrFromPaise } from "@/lib/money";
import type {
  AdminCategoryDTO,
  AdminProductDetailDTO,
} from "@/server/services/admin-catalogue.service";

const BADGE_OPTIONS = ["FEATURED", "COMBO", "NEW", "BESTSELLER"] as const;

type EditorTab = "details" | "variants" | "images";

interface VariantFormState {
  sku: string;
  packLabel: string;
  packLabelHi: string;
  isCombo: boolean;
  mrpRupees: string;
  priceRupees: string;
  stockOnHand: string;
  lowStockThreshold: string;
  weightGrams: string;
  isActive: boolean;
  sortOrder: string;
}

const EMPTY_VARIANT_FORM: VariantFormState = {
  sku: "",
  packLabel: "",
  packLabelHi: "",
  isCombo: false,
  mrpRupees: "",
  priceRupees: "",
  stockOnHand: "0",
  lowStockThreshold: "",
  weightGrams: "",
  isActive: true,
  sortOrder: "0",
};

export function ProductEditor({
  mode,
  categories,
  initialProduct,
  initialTab = "details",
}: {
  mode: "create" | "edit";
  categories: AdminCategoryDTO[];
  initialProduct?: AdminProductDetailDTO;
  initialTab?: EditorTab;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<EditorTab>(mode === "create" ? "details" : initialTab);
  const [product, setProduct] = useState<AdminProductDetailDTO | undefined>(initialProduct);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null,
  );

  // Details form
  const [categoryId, setCategoryId] = useState(
    initialProduct?.categoryId ?? categories[0]?.id ?? "",
  );
  const [title, setTitle] = useState(initialProduct?.title ?? "");
  const [titleHi, setTitleHi] = useState(initialProduct?.titleHi ?? "");
  const [slug, setSlug] = useState(initialProduct?.slug ?? "");
  const [shortDescription, setShortDescription] = useState(
    initialProduct?.shortDescription ?? "",
  );
  const [description, setDescription] = useState(initialProduct?.description ?? "");
  const [descriptionHi, setDescriptionHi] = useState(initialProduct?.descriptionHi ?? "");
  const [ingredients, setIngredients] = useState(initialProduct?.ingredients ?? "");
  const [benefits, setBenefits] = useState(initialProduct?.benefits ?? "");
  const [directionsForUse, setDirectionsForUse] = useState(
    initialProduct?.directionsForUse ?? "",
  );
  const [precautions, setPrecautions] = useState(initialProduct?.precautions ?? "");
  const [licenceInfo, setLicenceInfo] = useState(initialProduct?.licenceInfo ?? "");
  const [manufacturerDetails, setManufacturerDetails] = useState(
    initialProduct?.manufacturerDetails ?? "",
  );
  const [disclaimer, setDisclaimer] = useState(initialProduct?.disclaimer ?? "");
  const [hsnCode, setHsnCode] = useState(initialProduct?.hsnCode ?? "");
  const [gstRateBps, setGstRateBps] = useState(String(initialProduct?.gstRateBps ?? 0));
  const [badges, setBadges] = useState<string[]>(initialProduct?.badges ?? []);
  const [isFeatured, setIsFeatured] = useState(initialProduct?.isFeatured ?? false);
  const [status, setStatus] = useState<"DRAFT" | "PUBLISHED" | "ARCHIVED">(
    initialProduct?.status ?? "DRAFT",
  );
  const [complianceReviewed, setComplianceReviewed] = useState(
    Boolean(initialProduct?.complianceReviewedAt),
  );
  const [internalComplianceNotes, setInternalComplianceNotes] = useState(
    initialProduct?.internalComplianceNotes ?? "",
  );
  const [metaTitle, setMetaTitle] = useState(initialProduct?.metaTitle ?? "");
  const [metaDescription, setMetaDescription] = useState(initialProduct?.metaDescription ?? "");

  // Archive confirm
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [archiving, setArchiving] = useState(false);

  // Variants state
  const [editingVariantId, setEditingVariantId] = useState<string | null>(null);
  const [variantForm, setVariantForm] = useState<VariantFormState>(EMPTY_VARIANT_FORM);
  const [variantSaving, setVariantSaving] = useState(false);

  // Media gallery state
  const [pickerOpen, setPickerOpen] = useState(false);
  const [imageUrl, setImageUrl] = useState("");
  const [imageAltText, setImageAltText] = useState("");
  const [imagePrimary, setImagePrimary] = useState(false);
  const [imageSaving, setImageSaving] = useState(false);

  const selectedCategory = useMemo(
    () => categories.find((c) => c.id === categoryId),
    [categories, categoryId],
  );

  const publishChecklist = useMemo(() => {
    const activeVariants = (product?.variants ?? []).filter((v) => v.isActive);
    const imagesCount = (product?.images ?? []).length;
    return [
      {
        label: "Active category assigned",
        ok: Boolean(selectedCategory && selectedCategory.isActive),
      },
      {
        label: "At least one product image uploaded/attached",
        ok: imagesCount > 0,
      },
      {
        label: "At least one active sellable variant (with valid pricing)",
        ok: activeVariants.length > 0,
      },
      {
        label: "Standard product disclaimer provided",
        ok: disclaimer.trim().length > 0,
      },
      {
        label: "Administrator compliance & client-approval review confirmed",
        ok: complianceReviewed,
      },
    ];
  }, [selectedCategory, product, disclaimer, complianceReviewed]);

  async function reloadProduct(productId: string) {
    const data = await adminFetch<{ product: AdminProductDetailDTO }>(
      `/api/v1/admin/products/${productId}`,
    );
    setProduct(data.product);
    setStatus(data.product.status);
    setComplianceReviewed(Boolean(data.product.complianceReviewedAt));
  }

  function toggleBadge(badge: string) {
    setBadges((prev) =>
      prev.includes(badge) ? prev.filter((b) => b !== badge) : [...prev, badge],
    );
  }

  async function handleSaveProduct(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setFeedback(null);

    try {
      const payload = {
        categoryId,
        title: title.trim(),
        titleHi: titleHi.trim() || null,
        slug: slug.trim().toLowerCase(),
        shortDescription: shortDescription.trim() || null,
        description: description.trim(),
        descriptionHi: descriptionHi.trim() || null,
        ingredients: ingredients.trim() || null,
        benefits: benefits.trim() || null,
        directionsForUse: directionsForUse.trim() || null,
        precautions: precautions.trim() || null,
        licenceInfo: licenceInfo.trim() || null,
        manufacturerDetails: manufacturerDetails.trim() || null,
        disclaimer: disclaimer.trim() || null,
        hsnCode: hsnCode.trim() || null,
        gstRateBps: Number.parseInt(gstRateBps || "0", 10) || 0,
        badges,
        isFeatured,
        status: mode === "create" ? "DRAFT" : status,
        complianceReviewed,
        internalComplianceNotes: internalComplianceNotes.trim() || null,
        metaTitle: metaTitle.trim() || null,
        metaDescription: metaDescription.trim() || null,
      };

      if (mode === "create") {
        const data = await adminFetch<{ product: AdminProductDetailDTO }>(
          "/api/v1/admin/products",
          {
            method: "POST",
            body: JSON.stringify(payload),
          },
        );
        router.push(`/admin/products/${data.product.id}/edit?tab=variants`);
        router.refresh();
        return;
      }

      if (!product) return;
      const data = await adminFetch<{ product: AdminProductDetailDTO }>(
        `/api/v1/admin/products/${product.id}`,
        {
          method: "PATCH",
          body: JSON.stringify(payload),
        },
      );
      setProduct(data.product);
      setStatus(data.product.status);
      setComplianceReviewed(Boolean(data.product.complianceReviewedAt));
      setFeedback({
        type: "success",
        text: `Product "${data.product.title}" saved (${data.product.status}).`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof AdminApiError ? err.message : "Failed to save product.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleArchiveProduct() {
    if (!product) return;
    setArchiving(true);
    setFeedback(null);
    try {
      const data = await adminFetch<{ product: AdminProductDetailDTO }>(
        `/api/v1/admin/products/${product.id}`,
        { method: "DELETE" },
      );
      setProduct(data.product);
      setStatus("ARCHIVED");
      setArchiveOpen(false);
      setFeedback({
        type: "success",
        text: `Product "${data.product.title}" archived and hidden from storefront.`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof AdminApiError ? err.message : "Failed to archive product.",
      });
      setArchiveOpen(false);
    } finally {
      setArchiving(false);
    }
  }

  function startEditVariant(v: AdminProductDetailDTO["variants"][number]) {
    setEditingVariantId(v.id);
    setVariantForm({
      sku: v.sku,
      packLabel: v.packLabel,
      packLabelHi: v.packLabelHi ?? "",
      isCombo: v.isCombo,
      mrpRupees: paiseToRupeeInput(v.mrpPaise),
      priceRupees: paiseToRupeeInput(v.pricePaise),
      stockOnHand: String(v.stockOnHand),
      lowStockThreshold: v.lowStockThreshold !== null ? String(v.lowStockThreshold) : "",
      weightGrams: v.weightGrams !== null ? String(v.weightGrams) : "",
      isActive: v.isActive,
      sortOrder: String(v.sortOrder),
    });
    setFeedback(null);
  }

  async function handleSaveVariant(event: FormEvent) {
    event.preventDefault();
    if (!product) return;
    setVariantSaving(true);
    setFeedback(null);

    try {
      const mrpPaise = rupeeInputToPaise(variantForm.mrpRupees);
      const pricePaise = rupeeInputToPaise(variantForm.priceRupees);
      const base = {
        sku: variantForm.sku.trim().toUpperCase(),
        packLabel: variantForm.packLabel.trim(),
        packLabelHi: variantForm.packLabelHi.trim() || null,
        isCombo: variantForm.isCombo,
        mrpPaise,
        pricePaise,
        lowStockThreshold: variantForm.lowStockThreshold.trim()
          ? Number.parseInt(variantForm.lowStockThreshold, 10)
          : null,
        weightGrams: variantForm.weightGrams.trim()
          ? Number.parseInt(variantForm.weightGrams, 10)
          : null,
        isActive: variantForm.isActive,
        sortOrder: Number.parseInt(variantForm.sortOrder || "0", 10) || 0,
      };

      if (editingVariantId) {
        await adminFetch(`/api/v1/admin/variants/${editingVariantId}`, {
          method: "PATCH",
          body: JSON.stringify(base),
        });
        setFeedback({ type: "success", text: `Variant "${base.sku}" updated.` });
      } else {
        await adminFetch(`/api/v1/admin/products/${product.id}/variants`, {
          method: "POST",
          body: JSON.stringify({
            ...base,
            stockOnHand: Number.parseInt(variantForm.stockOnHand || "0", 10) || 0,
          }),
        });
        setFeedback({ type: "success", text: `Variant "${base.sku}" created.` });
      }

      setEditingVariantId(null);
      setVariantForm(EMPTY_VARIANT_FORM);
      await reloadProduct(product.id);
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof AdminApiError ? err.message : "Failed to save variant.",
      });
    } finally {
      setVariantSaving(false);
    }
  }

  async function handleDeactivateVariant(variantId: string) {
    if (!product) return;
    setFeedback(null);
    try {
      await adminFetch(`/api/v1/admin/variants/${variantId}`, {
        method: "DELETE",
      });
      setFeedback({ type: "success", text: "Variant deactivated safely." });
      await reloadProduct(product.id);
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof AdminApiError ? err.message : "Unable to deactivate variant.",
      });
    }
  }

  async function handleAttachImage(event: FormEvent) {
    event.preventDefault();
    if (!product) return;
    setImageSaving(true);
    setFeedback(null);
    try {
      await adminFetch(`/api/v1/admin/products/${product.id}/images`, {
        method: "POST",
        body: JSON.stringify({
          url: imageUrl.trim(),
          altText: imageAltText.trim(),
          isPrimary: imagePrimary || product.images.length === 0,
          sortOrder: product.images.length,
        }),
      });
      setImageUrl("");
      setImageAltText("");
      setImagePrimary(false);
      setFeedback({ type: "success", text: "Product image attached." });
      await reloadProduct(product.id);
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof AdminApiError ? err.message : "Failed to attach product image.",
      });
    } finally {
      setImageSaving(false);
    }
  }

  async function handleSetPrimaryImage(imageId: string) {
    if (!product) return;
    setFeedback(null);
    try {
      await adminFetch(`/api/v1/admin/products/${product.id}/images/${imageId}`, {
        method: "PATCH",
        body: JSON.stringify({ isPrimary: true }),
      });
      setFeedback({ type: "success", text: "Primary product image updated." });
      await reloadProduct(product.id);
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof AdminApiError ? err.message : "Failed to update primary image.",
      });
    }
  }

  async function handleRemoveImage(imageId: string) {
    if (!product) return;
    setFeedback(null);
    try {
      await adminFetch(`/api/v1/admin/products/${product.id}/images/${imageId}`, {
        method: "DELETE",
      });
      setFeedback({ type: "success", text: "Image detached from product." });
      await reloadProduct(product.id);
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof AdminApiError ? err.message : "Unable to remove image.",
      });
    }
  }

  const variantColumns: readonly TableColumn<AdminProductDetailDTO["variants"][number]>[] = [
    {
      key: "sku",
      header: "SKU & Pack",
      isRowHeader: true,
      render: (v) => (
        <div>
          <p className="font-mono text-xs font-semibold text-[#12372A]">{v.sku}</p>
          <p className="text-sm text-[#202820]">
            {v.packLabel} {v.isCombo ? "(Combo Pack)" : ""}
          </p>
        </div>
      ),
    },
    {
      key: "pricing",
      header: "MRP / Selling",
      align: "right",
      render: (v) => (
        <div className="text-sm">
          <p className="font-semibold text-[#12372A]">{formatInrFromPaise(v.pricePaise)}</p>
          <p className="text-xs text-[#525951] line-through">{formatInrFromPaise(v.mrpPaise)}</p>
        </div>
      ),
    },
    {
      key: "stock",
      header: "Stock (On-Hand / Avail)",
      align: "right",
      render: (v) => (
        <div className="text-xs">
          <p className="font-medium text-[#202820]">
            {v.stockOnHand} on hand · {v.availableStock} avail
          </p>
          <p className="text-[#525951]">{v.stockReserved} reserved</p>
        </div>
      ),
    },
    {
      key: "status",
      header: "State",
      render: (v) => (
        <Badge tone={v.isActive ? "herbal" : "neutral"}>
          {v.isActive ? "Active" : "Inactive"}
        </Badge>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (v) => (
        <div className="flex justify-end gap-1.5">
          <Button variant="secondary" size="sm" onClick={() => startEditVariant(v)}>
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            Edit
          </Button>
          {v.isActive && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => void handleDeactivateVariant(v.id)}
              className="text-[#8F1919] hover:bg-[#FDF0F0]"
            >
              Deactivate
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      {feedback && <Alert variant={feedback.type}>{feedback.text}</Alert>}

      {/* Tab Navigation (Edit Mode) */}
      {mode === "edit" && product && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E4DCC8] pb-3">
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Product editor sections">
            <button
              type="button"
              role="tab"
              aria-selected={tab === "details"}
              onClick={() => setTab("details")}
              data-testid="product-tab-details"
              className={`min-h-10 rounded-[6px] px-4 py-2 text-sm font-medium cursor-pointer ${
                tab === "details"
                  ? "bg-[#12372A] text-[#FAF7EF]"
                  : "border border-[#DFD5BC] bg-white text-[#202820] hover:bg-[#F2ECE0]"
              }`}
            >
              Details &amp; Compliance
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "variants"}
              onClick={() => setTab("variants")}
              data-testid="product-tab-variants"
              className={`inline-flex min-h-10 items-center gap-1.5 rounded-[6px] px-4 py-2 text-sm font-medium cursor-pointer ${
                tab === "variants"
                  ? "bg-[#12372A] text-[#FAF7EF]"
                  : "border border-[#DFD5BC] bg-white text-[#202820] hover:bg-[#F2ECE0]"
              }`}
            >
              <Layers className="h-4 w-4" aria-hidden="true" />
              Variants &amp; Combos ({product.variants.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "images"}
              onClick={() => setTab("images")}
              data-testid="product-tab-images"
              className={`inline-flex min-h-10 items-center gap-1.5 rounded-[6px] px-4 py-2 text-sm font-medium cursor-pointer ${
                tab === "images"
                  ? "bg-[#12372A] text-[#FAF7EF]"
                  : "border border-[#DFD5BC] bg-white text-[#202820] hover:bg-[#F2ECE0]"
              }`}
            >
              <ImageIcon className="h-4 w-4" aria-hidden="true" />
              Images ({product.images.length})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {product.status === "PUBLISHED" && (
              <Link
                href={`/products/${product.slug}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-10 items-center gap-1.5 rounded-[6px] border border-[#DFD5BC] bg-white px-3 text-xs font-medium text-[#12372A] hover:bg-[#F2ECE0]"
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                View Live Page
              </Link>
            )}
            {product.status !== "ARCHIVED" && (
              <Button variant="danger" size="sm" onClick={() => setArchiveOpen(true)}>
                <Archive className="h-4 w-4" aria-hidden="true" />
                Archive Product
              </Button>
            )}
          </div>
        </div>
      )}

      {/* TAB 1: DETAILS & PUBLISHING */}
      {tab === "details" && (
        <form onSubmit={handleSaveProduct} className="grid gap-6 xl:grid-cols-12">
          <div className="space-y-6 xl:col-span-8">
            <AdminPanel title="Product Identity & Bilingual Copy">
              <div className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <TextInput
                    label="Product Title (English)"
                    required
                    value={title}
                    onChange={(e) => {
                      const val = e.target.value;
                      setTitle(val);
                      if (mode === "create") setSlug(slugifyText(val));
                    }}
                    placeholder="e.g., SASA Herbal Wellness Churna"
                  />
                  <TextInput
                    label="Product Title (Hindi)"
                    value={titleHi}
                    onChange={(e) => setTitleHi(e.target.value)}
                    placeholder="हिंदी उत्पाद नाम"
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <TextInput
                    label="URL Slug"
                    required
                    value={slug}
                    onChange={(e) => setSlug(slugifyText(e.target.value))}
                    placeholder="sasa-herbal-wellness-churna"
                  />
                  <SelectField
                    label="Category"
                    required
                    value={categoryId}
                    options={categories.map((c) => ({
                      value: c.id,
                      label: `${c.name}${c.isActive ? "" : " (Inactive)"}`,
                    }))}
                    onChange={(e) => setCategoryId(e.target.value)}
                  />
                </div>

                <TextAreaField
                  label="Short Summary"
                  rows={2}
                  value={shortDescription}
                  onChange={(e) => setShortDescription(e.target.value)}
                  placeholder="Concise summary shown on product cards and header highlights."
                />

                <TextAreaField
                  label="Detailed Description (English)"
                  required
                  rows={5}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Verified product overview (avoid unverified medical claims)."
                />

                <TextAreaField
                  label="Detailed Description (Hindi)"
                  rows={4}
                  value={descriptionHi}
                  onChange={(e) => setDescriptionHi(e.target.value)}
                />
              </div>
            </AdminPanel>

            <AdminPanel title="Ayurvedic Disclosures & Regulatory Information">
              <div className="space-y-4">
                <Alert variant="warning">
                  Enter only client-verified ingredients, usage directions, manufacturer
                  details, and licence numbers. Never invent AYUSH/FSSAI licence numbers or
                  disease-cure claims.
                </Alert>
                <div className="grid gap-4 sm:grid-cols-2">
                  <TextAreaField
                    label="Ingredients"
                    rows={3}
                    value={ingredients}
                    onChange={(e) => setIngredients(e.target.value)}
                  />
                  <TextAreaField
                    label="Traditional Wellness Benefits"
                    rows={3}
                    value={benefits}
                    onChange={(e) => setBenefits(e.target.value)}
                  />
                  <TextAreaField
                    label="Directions for Use"
                    rows={3}
                    value={directionsForUse}
                    onChange={(e) => setDirectionsForUse(e.target.value)}
                  />
                  <TextAreaField
                    label="Precautions"
                    rows={3}
                    value={precautions}
                    onChange={(e) => setPrecautions(e.target.value)}
                  />
                  <TextAreaField
                    label="Applicable Licence Information"
                    rows={2}
                    value={licenceInfo}
                    onChange={(e) => setLicenceInfo(e.target.value)}
                    placeholder="Verified licence number if applicable to product category"
                  />
                  <TextAreaField
                    label="Manufacturer / Marketed By Details"
                    rows={2}
                    value={manufacturerDetails}
                    onChange={(e) => setManufacturerDetails(e.target.value)}
                  />
                </div>
                <TextAreaField
                  label="Customer Disclaimer (Required before Publishing)"
                  rows={2}
                  value={disclaimer}
                  onChange={(e) => setDisclaimer(e.target.value)}
                  placeholder="Ayurvedic wellness product. Not intended to diagnose, treat, cure, or prevent any disease."
                />
              </div>
            </AdminPanel>

            <AdminPanel title="SEO & Tax Classification Metadata">
              <div className="grid gap-4 sm:grid-cols-2">
                <TextInput
                  label="SEO Meta Title"
                  value={metaTitle}
                  onChange={(e) => setMetaTitle(e.target.value)}
                />
                <TextInput
                  label="HSN Code (optional)"
                  value={hsnCode}
                  onChange={(e) => setHsnCode(e.target.value)}
                />
                <div className="sm:col-span-2">
                  <TextAreaField
                    label="SEO Meta Description"
                    rows={2}
                    value={metaDescription}
                    onChange={(e) => setMetaDescription(e.target.value)}
                  />
                </div>
                <TextInput
                  label="GST Rate (basis points, e.g. 1200 = 12%)"
                  type="number"
                  min={0}
                  max={2800}
                  value={gstRateBps}
                  onChange={(e) => setGstRateBps(e.target.value)}
                />
              </div>
            </AdminPanel>
          </div>

          {/* Right Rail: Lifecycle, Compliance Review & Badges */}
          <div className="space-y-6 xl:col-span-4">
            <AdminPanel title="Publication & Compliance Gate">
              <div className="space-y-4">
                {mode === "create" ? (
                  <Alert variant="info">
                    New products start in <strong>DRAFT</strong> status. Save details first to
                    add variants, product images, and publish.
                  </Alert>
                ) : (
                  <SelectField
                    label="Publication Status"
                    value={status}
                    options={[
                      { value: "DRAFT", label: "DRAFT (Hidden from Storefront)" },
                      { value: "PUBLISHED", label: "PUBLISHED (Live on Storefront)" },
                      { value: "ARCHIVED", label: "ARCHIVED (Retired Safely)" },
                    ]}
                    onChange={(e) =>
                      setStatus(e.target.value as "DRAFT" | "PUBLISHED" | "ARCHIVED")
                    }
                  />
                )}

                <div className="rounded-[6px] border border-[#E4DCC8] bg-[#FAF7EF] p-3.5 space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#525951]">
                    Publishing Readiness
                  </p>
                  <ul className="space-y-1.5 text-xs">
                    {publishChecklist.map((row) => (
                      <li key={row.label} className="flex items-start gap-2">
                        {row.ok ? (
                          <CheckCircle2
                            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1D643D]"
                            aria-hidden="true"
                          />
                        ) : (
                          <XCircle
                            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8F1919]"
                            aria-hidden="true"
                          />
                        )}
                        <span className={row.ok ? "text-[#1D643D]" : "text-[#525951]"}>
                          {row.label}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <label className="flex items-start gap-2.5 text-sm font-medium text-[#202820]">
                  <input
                    type="checkbox"
                    checked={complianceReviewed}
                    onChange={(e) => setComplianceReviewed(e.target.checked)}
                    className="mt-1 h-4 w-4 shrink-0 rounded border-[#767C74] accent-[#12372A]"
                  />
                  <span>
                    I confirm product text, ingredients, and disclosures have been reviewed
                    against client-approved material.
                  </span>
                </label>

                <TextAreaField
                  label="Internal Compliance Notes (Private — Never Shown Publicly)"
                  rows={3}
                  value={internalComplianceNotes}
                  onChange={(e) => setInternalComplianceNotes(e.target.value)}
                  placeholder="Record verification source, client sign-off date, or pending label items…"
                />

                <div className="space-y-2 border-t border-[#EFE8D7] pt-3">
                  <label className="flex items-center gap-2.5 text-sm font-medium text-[#202820]">
                    <input
                      type="checkbox"
                      checked={isFeatured}
                      onChange={(e) => setIsFeatured(e.target.checked)}
                      className="h-4 w-4 rounded border-[#767C74] accent-[#12372A]"
                    />
                    Feature on Homepage
                  </label>

                  <p className="pt-1 text-xs font-semibold uppercase tracking-[0.12em] text-[#525951]">
                    Merchandising Badges
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {BADGE_OPTIONS.map((b) => {
                      const active = badges.includes(b);
                      return (
                        <button
                          key={b}
                          type="button"
                          onClick={() => toggleBadge(b)}
                          className={`rounded-[4px] border px-2.5 py-1 text-xs font-medium cursor-pointer ${
                            active
                              ? "border-[#12372A] bg-[#12372A] text-[#FAF7EF]"
                              : "border-[#DFD5BC] bg-white text-[#202820] hover:bg-[#F2ECE0]"
                          }`}
                        >
                          {b}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  loading={saving}
                  className="w-full"
                  data-testid="save-product-btn"
                >
                  {mode === "create" ? "Create Draft & Continue to Variants" : "Save Product"}
                </Button>
              </div>
            </AdminPanel>
          </div>
        </form>
      )}

      {/* TAB 2: VARIANTS & COMBO PACKS */}
      {tab === "variants" && product && (
        <div className="grid gap-6 xl:grid-cols-12">
          <div className="space-y-4 xl:col-span-7">
            <ResponsiveTable
              caption={`Variants & Combo Packs for ${product.title}`}
              columns={variantColumns}
              rows={product.variants}
              rowKey={(v) => v.id}
              emptyMessage="No sellable variants yet. Add at least one active pack size or combo variant on the right."
            />
            <Alert variant="info">
              To adjust live inventory after a variant is created, use{" "}
              <Link href="/admin/inventory" className="font-semibold underline">
                Inventory Management
              </Link>{" "}
              so every stock change is recorded in the auditable movement ledger.
            </Alert>
          </div>

          <div className="xl:col-span-5">
            <AdminPanel title={editingVariantId ? "Edit Variant" : "Add Variant / Combo Pack"}>
              <form onSubmit={handleSaveVariant} className="space-y-4" data-testid="variant-form">
                <TextInput
                  label="Unique SKU"
                  required
                  value={variantForm.sku}
                  onChange={(e) =>
                    setVariantForm((p) => ({ ...p, sku: e.target.value.toUpperCase() }))
                  }
                  placeholder="SASA-PROD-100G"
                />
                <div className="grid gap-4 sm:grid-cols-2">
                  <TextInput
                    label="Pack Size / Label (English)"
                    required
                    value={variantForm.packLabel}
                    onChange={(e) =>
                      setVariantForm((p) => ({ ...p, packLabel: e.target.value }))
                    }
                    placeholder="100g Bottle / Pack of 2"
                  />
                  <TextInput
                    label="Pack Label (Hindi)"
                    value={variantForm.packLabelHi}
                    onChange={(e) =>
                      setVariantForm((p) => ({ ...p, packLabelHi: e.target.value }))
                    }
                    placeholder="100 ग्राम पैक"
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <TextInput
                    label="MRP (₹)"
                    type="number"
                    step="0.01"
                    min="1"
                    required
                    hint="Stored as exact integer paise."
                    value={variantForm.mrpRupees}
                    onChange={(e) =>
                      setVariantForm((p) => ({ ...p, mrpRupees: e.target.value }))
                    }
                  />
                  <TextInput
                    label="Selling Price (₹)"
                    type="number"
                    step="0.01"
                    min="1"
                    required
                    hint="Must be ≤ MRP."
                    value={variantForm.priceRupees}
                    onChange={(e) =>
                      setVariantForm((p) => ({ ...p, priceRupees: e.target.value }))
                    }
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  {!editingVariantId && (
                    <TextInput
                      label="Opening Stock"
                      type="number"
                      min="0"
                      value={variantForm.stockOnHand}
                      onChange={(e) =>
                        setVariantForm((p) => ({ ...p, stockOnHand: e.target.value }))
                      }
                    />
                  )}
                  <TextInput
                    label="Low-Stock Alert"
                    type="number"
                    min="0"
                    placeholder="Default"
                    value={variantForm.lowStockThreshold}
                    onChange={(e) =>
                      setVariantForm((p) => ({ ...p, lowStockThreshold: e.target.value }))
                    }
                  />
                  <TextInput
                    label="Weight (g)"
                    type="number"
                    min="1"
                    value={variantForm.weightGrams}
                    onChange={(e) =>
                      setVariantForm((p) => ({ ...p, weightGrams: e.target.value }))
                    }
                  />
                </div>

                <div className="flex flex-wrap gap-5">
                  <label className="flex items-center gap-2 text-sm font-medium text-[#202820]">
                    <input
                      type="checkbox"
                      checked={variantForm.isCombo}
                      onChange={(e) =>
                        setVariantForm((p) => ({ ...p, isCombo: e.target.checked }))
                      }
                      className="h-4 w-4 rounded accent-[#12372A]"
                    />
                    Combo Pack
                  </label>
                  <label className="flex items-center gap-2 text-sm font-medium text-[#202820]">
                    <input
                      type="checkbox"
                      checked={variantForm.isActive}
                      onChange={(e) =>
                        setVariantForm((p) => ({ ...p, isActive: e.target.checked }))
                      }
                      className="h-4 w-4 rounded accent-[#12372A]"
                    />
                    Active / Sellable
                  </label>
                </div>

                <div className="flex flex-wrap gap-2 pt-2">
                  <Button type="submit" variant="primary" loading={variantSaving}>
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    {editingVariantId ? "Update Variant" : "Add Variant"}
                  </Button>
                  {editingVariantId && (
                    <Button
                      variant="secondary"
                      onClick={() => {
                        setEditingVariantId(null);
                        setVariantForm(EMPTY_VARIANT_FORM);
                      }}
                    >
                      Cancel
                    </Button>
                  )}
                </div>
              </form>
            </AdminPanel>
          </div>
        </div>
      )}

      {/* TAB 3: PRODUCT IMAGES GALLERY */}
      {tab === "images" && product && (
        <div className="grid gap-6 xl:grid-cols-12">
          <div className="xl:col-span-7">
            <AdminPanel title={`Product Gallery (${product.images.length})`}>
              {product.images.length === 0 ? (
                <p className="py-8 text-center text-sm text-[#525951]">
                  No images attached yet. Upload or select an image from the Media Library on
                  the right.
                </p>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2">
                  {product.images.map((img) => (
                    <div
                      key={img.id}
                      className="overflow-hidden rounded-[8px] border border-[#E4DCC8] bg-[#FAF7EF]"
                    >
                      <div className="relative aspect-[4/3] bg-[#F2ECE0]">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={img.url}
                          alt={img.altText}
                          className="h-full w-full object-cover"
                        />
                        {img.isPrimary && (
                          <span className="absolute top-2 left-2 rounded-[4px] bg-[#12372A] px-2 py-0.5 text-[0.6875rem] font-semibold text-[#FAF7EF]">
                            Primary
                          </span>
                        )}
                      </div>
                      <div className="space-y-2 p-3">
                        <p className="truncate text-xs font-medium text-[#202820]">
                          {img.altText}
                        </p>
                        <div className="flex items-center gap-2">
                          {!img.isPrimary && (
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => void handleSetPrimaryImage(img.id)}
                            >
                              <Star className="h-3.5 w-3.5" aria-hidden="true" />
                              Set Primary
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => void handleRemoveImage(img.id)}
                            className="text-[#8F1919] hover:bg-[#FDF0F0]"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Remove
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </AdminPanel>
          </div>

          <div className="xl:col-span-5">
            <AdminPanel title="Attach Product Image">
              <form onSubmit={handleAttachImage} className="space-y-4">
                <div className="space-y-2">
                  <TextInput
                    label="Image URL"
                    required
                    value={imageUrl}
                    onChange={(e) => setImageUrl(e.target.value)}
                    placeholder="/api/v1/media/..."
                  />
                  <Button variant="gold" size="sm" onClick={() => setPickerOpen(true)}>
                    <ImageIcon className="h-4 w-4" aria-hidden="true" />
                    Choose or Upload from Media Library
                  </Button>
                </div>

                <TextInput
                  label="Accessible Alt Text"
                  required
                  value={imageAltText}
                  onChange={(e) => setImageAltText(e.target.value)}
                  placeholder="Describe the product bottle or label clearly"
                />

                <label className="flex items-center gap-2 text-sm font-medium text-[#202820]">
                  <input
                    type="checkbox"
                    checked={imagePrimary}
                    onChange={(e) => setImagePrimary(e.target.checked)}
                    className="h-4 w-4 rounded accent-[#12372A]"
                  />
                  Set as primary product card image
                </label>

                <Button type="submit" variant="primary" loading={imageSaving}>
                  Attach Image
                </Button>
              </form>
            </AdminPanel>
          </div>
        </div>
      )}

      <MediaPickerDialog
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onSelect={(asset) => {
          setImageUrl(asset.publicUrl);
          if (!imageAltText && asset.altText) {
            setImageAltText(asset.altText);
          }
        }}
      />

      <AdminConfirmDialog
        open={archiveOpen}
        onClose={() => setArchiveOpen(false)}
        onConfirm={handleArchiveProduct}
        loading={archiving}
        title="Archive Product"
        description="Archive this product? It will immediately disappear from the storefront while preserving historical records."
        confirmLabel="Archive Product"
      />
    </div>
  );
}
