"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { SlidersHorizontal, Search, X } from "lucide-react";
import { ProductCard } from "@/components/ui/product-card";
import { Button, ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";
import type {
  CategoryTreeNode,
  PaginatedProductsResult,
} from "@/types/storefront";
import type { ProductSortOption } from "@/server/validation/storefront";

export interface CatalogueExplorerProps {
  basePath: string;
  categories: CategoryTreeNode[];
  result: PaginatedProductsResult;
  activeFilters: {
    q?: string;
    category?: string;
    subcategory?: string;
    inStock: boolean;
    badge?: string;
    sort: ProductSortOption;
    page: number;
  };
  lockedCategorySlug?: string;
  lockedCategoryChildren?: Array<{
    id: string;
    name: string;
    nameHi: string | null;
    slug: string;
  }>;
}

function buildFilterUrl(
  basePath: string,
  params: {
    q?: string;
    category?: string;
    subcategory?: string;
    inStock?: boolean;
    badge?: string;
    sort?: ProductSortOption;
    page?: number;
  },
  lockedCategorySlug?: string,
): string {
  const qs = new URLSearchParams();
  if (params.q && params.q.trim()) qs.set("q", params.q.trim());
  if (!lockedCategorySlug && params.category) qs.set("category", params.category);
  if (params.subcategory) qs.set("subcategory", params.subcategory);
  if (params.inStock) qs.set("inStock", "true");
  if (params.badge) qs.set("badge", params.badge);
  if (params.sort && params.sort !== "featured") qs.set("sort", params.sort);
  if (params.page && params.page > 1) qs.set("page", String(params.page));

  const queryStr = qs.toString();
  return queryStr ? `${basePath}?${queryStr}` : basePath;
}

export function CatalogueExplorer({
  basePath,
  categories,
  result,
  activeFilters,
  lockedCategorySlug,
  lockedCategoryChildren,
}: CatalogueExplorerProps) {
  const router = useRouter();
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const filterDialogRef = useRef<HTMLDialogElement>(null);
  const sortSelectId = useId();
  const searchInputId = useId();

  useEffect(() => {
    const dialog = filterDialogRef.current;
    if (!dialog) return;
    if (mobileFilterOpen && !dialog.open) {
      dialog.showModal();
    } else if (!mobileFilterOpen && dialog.open) {
      dialog.close();
    }
  }, [mobileFilterOpen]);

  useEffect(() => {
    const dialog = filterDialogRef.current;
    if (!dialog) return;
    const handleClose = () => setMobileFilterOpen(false);
    dialog.addEventListener("close", handleClose);
    return () => dialog.removeEventListener("close", handleClose);
  }, []);

  function navigateWith(overrides: Partial<CatalogueExplorerProps["activeFilters"]>) {
    const merged = {
      ...activeFilters,
      ...overrides,
      page: overrides.page ?? 1,
    };
    router.push(buildFilterUrl(basePath, merged, lockedCategorySlug));
  }

  function handleSearchSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const qVal = String(formData.get("q") ?? "").trim();
    setMobileFilterOpen(false);
    navigateWith({ q: qVal || undefined, page: 1 });
  }

  const hasAnyActiveFilter = Boolean(
    activeFilters.q ||
      (!lockedCategorySlug && activeFilters.category) ||
      activeFilters.subcategory ||
      activeFilters.inStock ||
      activeFilters.badge,
  );

  const filterPanelContent = (
    <div className="space-y-6">
      {/* Search Filter */}
      <div>
        <h2 className="font-sans text-xs font-semibold uppercase tracking-[0.16em] text-[#73571E]">
          Search Catalogue
        </h2>
        <form onSubmit={handleSearchSubmit} className="mt-2.5 flex gap-2">
          <label htmlFor={searchInputId} className="visually-hidden">
            Filter products by keyword
          </label>
          <input
            key={activeFilters.q ?? ""}
            id={searchInputId}
            name="q"
            type="search"
            defaultValue={activeFilters.q ?? ""}
            placeholder="Search name, herb, SKU…"
            className="min-h-10 flex-1 rounded-[6px] border border-[#6F776E] bg-white px-3 text-sm text-[#202820]"
          />
          <Button type="submit" variant="primary" size="sm" aria-label="Apply search">
            <Search className="h-4 w-4" aria-hidden="true" />
          </Button>
        </form>
      </div>

      {/* Category & Subcategory Tree */}
      {!lockedCategorySlug ? (
        <div>
          <h2 className="font-sans text-xs font-semibold uppercase tracking-[0.16em] text-[#73571E]">
            Categories
          </h2>
          <ul className="mt-2.5 space-y-1 text-sm">
            <li>
              <Link
                href={buildFilterUrl(basePath, {
                  ...activeFilters,
                  category: undefined,
                  subcategory: undefined,
                  page: 1,
                })}
                onClick={() => setMobileFilterOpen(false)}
                className={`flex min-h-9 items-center justify-between rounded-[6px] px-2.5 py-1.5 ${
                  !activeFilters.category && !activeFilters.subcategory
                    ? "bg-[#12372A] font-semibold text-[#FAF7EF]"
                    : "text-[#202820] hover:bg-[#F2ECE0]"
                }`}
              >
                <span>All Formulations</span>
              </Link>
            </li>
            {categories.map((cat) => {
              const catSelected =
                activeFilters.category === cat.slug && !activeFilters.subcategory;
              return (
                <li key={cat.id} className="space-y-0.5">
                  <Link
                    href={buildFilterUrl(basePath, {
                      ...activeFilters,
                      category: cat.slug,
                      subcategory: undefined,
                      page: 1,
                    })}
                    onClick={() => setMobileFilterOpen(false)}
                    className={`flex min-h-9 items-center justify-between rounded-[6px] px-2.5 py-1.5 ${
                      catSelected
                        ? "bg-[#12372A] font-semibold text-[#FAF7EF]"
                        : "text-[#202820] hover:bg-[#F2ECE0]"
                    }`}
                  >
                    <span>{cat.name}</span>
                    <span
                      className={`text-xs ${
                        catSelected ? "text-[#E8D09B]" : "text-[#4F584F]"
                      }`}
                    >
                      {cat.productCount}
                    </span>
                  </Link>
                  {cat.children.length > 0 && (
                    <ul className="ml-3 space-y-0.5 border-l border-[#E4DCC8] pl-2.5">
                      {cat.children.map((sub) => {
                        const subSelected = activeFilters.subcategory === sub.slug;
                        return (
                          <li key={sub.id}>
                            <Link
                              href={buildFilterUrl(basePath, {
                                ...activeFilters,
                                category: cat.slug,
                                subcategory: sub.slug,
                                page: 1,
                              })}
                              onClick={() => setMobileFilterOpen(false)}
                              className={`flex min-h-8 items-center justify-between rounded-[5px] px-2 py-1 text-xs ${
                                subSelected
                                  ? "bg-[#426B45] font-semibold text-[#FAF7EF]"
                                  : "text-[#4F584F] hover:bg-[#F2ECE0] hover:text-[#202820]"
                              }`}
                            >
                              <span>{sub.name}</span>
                              <span>{sub.productCount}</span>
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ) : lockedCategoryChildren && lockedCategoryChildren.length > 0 ? (
        <div>
          <h2 className="font-sans text-xs font-semibold uppercase tracking-[0.16em] text-[#73571E]">
            Subcategories
          </h2>
          <ul className="mt-2.5 space-y-1 text-sm">
            <li>
              <Link
                href={buildFilterUrl(
                  basePath,
                  { ...activeFilters, subcategory: undefined, page: 1 },
                  lockedCategorySlug,
                )}
                onClick={() => setMobileFilterOpen(false)}
                className={`block rounded-[6px] px-2.5 py-2 ${
                  !activeFilters.subcategory
                    ? "bg-[#12372A] font-semibold text-[#FAF7EF]"
                    : "text-[#202820] hover:bg-[#F2ECE0]"
                }`}
              >
                All in this category
              </Link>
            </li>
            {lockedCategoryChildren.map((sub) => (
              <li key={sub.id}>
                <Link
                  href={buildFilterUrl(
                    basePath,
                    { ...activeFilters, subcategory: sub.slug, page: 1 },
                    lockedCategorySlug,
                  )}
                  onClick={() => setMobileFilterOpen(false)}
                  className={`block rounded-[6px] px-2.5 py-2 ${
                    activeFilters.subcategory === sub.slug
                      ? "bg-[#12372A] font-semibold text-[#FAF7EF]"
                      : "text-[#202820] hover:bg-[#F2ECE0]"
                  }`}
                >
                  {sub.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {/* Stock Availability & Offers */}
      <div className="space-y-3 border-t border-[#E4DCC8] pt-5">
        <h2 className="font-sans text-xs font-semibold uppercase tracking-[0.16em] text-[#73571E]">
          Availability &amp; Type
        </h2>
        <label className="flex min-h-10 cursor-pointer items-center gap-2.5 text-sm text-[#202820]">
          <input
            type="checkbox"
            checked={activeFilters.inStock}
            onChange={(e) => {
              setMobileFilterOpen(false);
              navigateWith({ inStock: e.target.checked, page: 1 });
            }}
            className="h-4 w-4 accent-[#12372A]"
          />
          <span>In stock only</span>
        </label>
        <label className="flex min-h-10 cursor-pointer items-center gap-2.5 text-sm text-[#202820]">
          <input
            type="checkbox"
            checked={activeFilters.badge === "COMBO"}
            onChange={(e) => {
              setMobileFilterOpen(false);
              navigateWith({
                badge: e.target.checked ? "COMBO" : undefined,
                page: 1,
              });
            }}
            className="h-4 w-4 accent-[#12372A]"
          />
          <span>Combo packs only</span>
        </label>
      </div>

      {hasAnyActiveFilter && (
        <div className="border-t border-[#E4DCC8] pt-4">
          <ButtonLink
            href={basePath}
            variant="gold"
            size="sm"
            className="w-full"
            onClick={() => setMobileFilterOpen(false)}
          >
            Clear All Filters
          </ButtonLink>
        </div>
      )}
    </div>
  );

  const startIndex =
    result.meta.total === 0 ? 0 : (result.meta.page - 1) * result.meta.limit + 1;
  const endIndex = Math.min(
    result.meta.page * result.meta.limit,
    result.meta.total,
  );

  return (
    <div className="grid gap-8 lg:grid-cols-12">
      {/* Desktop Sticky Sidebar Filters */}
      <aside
        aria-label="Catalogue filters"
        className="hidden lg:block lg:col-span-3"
      >
        <div className="sticky top-24 rounded-[10px] border border-[#E4DCC8] bg-white p-5">
          {filterPanelContent}
        </div>
      </aside>

      {/* Main Results Column */}
      <div className="lg:col-span-9">
        {/* Toolbar: Result Count, Mobile Filter Button, Sort */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[#E4DCC8] bg-white px-4 py-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileFilterOpen(true)}
              data-testid="mobile-filters-trigger"
              className="inline-flex lg:hidden min-h-10 items-center gap-2 rounded-[6px] border border-[#12372A] bg-[#F2ECE0] px-3.5 text-sm font-semibold text-[#12372A] cursor-pointer"
            >
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
              Filters
            </button>
            <p className="text-sm text-[#4F584F]" data-testid="catalogue-count">
              {result.meta.total === 0
                ? "0 formulations found"
                : `Showing ${startIndex}–${endIndex} of ${result.meta.total} formulations`}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <label
              htmlFor={sortSelectId}
              className="text-xs font-semibold uppercase tracking-[0.12em] text-[#4F584F]"
            >
              Sort
            </label>
            <select
              id={sortSelectId}
              value={activeFilters.sort}
              onChange={(e) =>
                navigateWith({
                  sort: e.target.value as ProductSortOption,
                  page: 1,
                })
              }
              className="min-h-10 rounded-[6px] border border-[#6F776E] bg-white px-3 text-sm text-[#202820]"
            >
              <option value="featured">Featured</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
              <option value="newest">Newest Arrivals</option>
            </select>
          </div>
        </div>

        {/* Active Filter Pills */}
        {hasAnyActiveFilter && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {activeFilters.q && (
              <Link
                href={buildFilterUrl(
                  basePath,
                  { ...activeFilters, q: undefined, page: 1 },
                  lockedCategorySlug,
                )}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#C6A15B] bg-[#FAF7EF] px-3 py-1 text-xs font-medium text-[#202820] hover:bg-[#F2ECE0]"
              >
                Search: &ldquo;{activeFilters.q}&rdquo;
                <X className="h-3 w-3" aria-hidden="true" />
              </Link>
            )}
            {!lockedCategorySlug && activeFilters.category && (
              <Link
                href={buildFilterUrl(basePath, {
                  ...activeFilters,
                  category: undefined,
                  subcategory: undefined,
                  page: 1,
                })}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#C6A15B] bg-[#FAF7EF] px-3 py-1 text-xs font-medium text-[#202820] hover:bg-[#F2ECE0]"
              >
                Category: {activeFilters.category}
                <X className="h-3 w-3" aria-hidden="true" />
              </Link>
            )}
            {activeFilters.subcategory && (
              <Link
                href={buildFilterUrl(
                  basePath,
                  { ...activeFilters, subcategory: undefined, page: 1 },
                  lockedCategorySlug,
                )}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#C6A15B] bg-[#FAF7EF] px-3 py-1 text-xs font-medium text-[#202820] hover:bg-[#F2ECE0]"
              >
                Subcategory: {activeFilters.subcategory}
                <X className="h-3 w-3" aria-hidden="true" />
              </Link>
            )}
            {activeFilters.inStock && (
              <Link
                href={buildFilterUrl(
                  basePath,
                  { ...activeFilters, inStock: false, page: 1 },
                  lockedCategorySlug,
                )}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#C6A15B] bg-[#FAF7EF] px-3 py-1 text-xs font-medium text-[#202820] hover:bg-[#F2ECE0]"
              >
                In Stock Only
                <X className="h-3 w-3" aria-hidden="true" />
              </Link>
            )}
            {activeFilters.badge && (
              <Link
                href={buildFilterUrl(
                  basePath,
                  { ...activeFilters, badge: undefined, page: 1 },
                  lockedCategorySlug,
                )}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#C6A15B] bg-[#FAF7EF] px-3 py-1 text-xs font-medium text-[#202820] hover:bg-[#F2ECE0]"
              >
                {activeFilters.badge}
                <X className="h-3 w-3" aria-hidden="true" />
              </Link>
            )}
          </div>
        )}

        {/* Product Grid or Empty State */}
        {result.items.length === 0 ? (
          <div className="mt-6">
            <EmptyState
              title="No matching formulations found"
              description="Try adjusting your search keywords, category selection, or availability filters to explore our full Ayurvedic catalogue."
              action={
                <ButtonLink href="/shop" variant="primary" size="md">
                  View All Formulations
                </ButtonLink>
              }
            />
          </div>
        ) : (
          <div className="mt-6 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {result.items.map((product, idx) => (
              <ProductCard
                key={product.id}
                product={product}
                priorityImage={idx === 0}
              />
            ))}
          </div>
        )}

        {/* Pagination */}
        {result.meta.totalPages > 1 && (
          <nav
            aria-label="Catalogue pagination"
            className="mt-8 flex flex-wrap items-center justify-center gap-2"
          >
            {result.meta.page > 1 && (
              <Link
                href={buildFilterUrl(
                  basePath,
                  { ...activeFilters, page: result.meta.page - 1 },
                  lockedCategorySlug,
                )}
                className="inline-flex min-h-10 items-center rounded-[6px] border border-[#C8BEA4] bg-white px-4 text-sm font-medium text-[#202820] hover:bg-[#F2ECE0]"
              >
                Previous
              </Link>
            )}
            {Array.from({ length: result.meta.totalPages }, (_, i) => i + 1).map(
              (pageNum) => {
                const isCurrent = pageNum === result.meta.page;
                return (
                  <Link
                    key={pageNum}
                    href={buildFilterUrl(
                      basePath,
                      { ...activeFilters, page: pageNum },
                      lockedCategorySlug,
                    )}
                    aria-current={isCurrent ? "page" : undefined}
                    className={`inline-flex h-10 min-w-10 items-center justify-center rounded-[6px] border px-3 text-sm font-semibold ${
                      isCurrent
                        ? "border-[#12372A] bg-[#12372A] text-[#FAF7EF]"
                        : "border-[#C8BEA4] bg-white text-[#202820] hover:bg-[#F2ECE0]"
                    }`}
                  >
                    {pageNum}
                  </Link>
                );
              },
            )}
            {result.meta.page < result.meta.totalPages && (
              <Link
                href={buildFilterUrl(
                  basePath,
                  { ...activeFilters, page: result.meta.page + 1 },
                  lockedCategorySlug,
                )}
                className="inline-flex min-h-10 items-center rounded-[6px] border border-[#C8BEA4] bg-white px-4 text-sm font-medium text-[#202820] hover:bg-[#F2ECE0]"
              >
                Next
              </Link>
            )}
          </nav>
        )}
      </div>

      {/* Mobile Filter Native <dialog> Drawer */}
      <dialog
        ref={filterDialogRef}
        id="mobile-catalogue-filters"
        aria-label="Filter formulations"
        className="sasa-drawer-dialog"
        onClick={(e) => {
          if (e.target === filterDialogRef.current) {
            setMobileFilterOpen(false);
          }
        }}
      >
        <div className="flex h-full w-[min(90vw,22rem)] flex-col bg-[#FAF7EF] text-[#202820] shadow-[0_20px_44px_rgba(13,41,31,0.34)]">
          <div className="flex items-center justify-between border-b border-[#E4DCC8] bg-white px-4 py-3.5">
            <h2 className="font-serif text-lg font-semibold text-[#12372A]">
              Filter Catalogue
            </h2>
            <button
              type="button"
              onClick={() => setMobileFilterOpen(false)}
              aria-label="Close filters"
              className="inline-flex h-10 w-10 items-center justify-center rounded-[6px] text-[#202820] hover:bg-[#F2ECE0] cursor-pointer"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-4">{filterPanelContent}</div>
        </div>
      </dialog>
    </div>
  );
}
