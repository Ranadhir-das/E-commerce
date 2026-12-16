import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, BookOpen, Calendar, User } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { ButtonLink } from "@/components/ui/button";
import { PageContainer, SectionBand } from "@/components/ui/container";
import { defaultCmsService } from "@/server/services/cms.service";
import { isDatabaseConfigured } from "@/server/db/prisma";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Wellness Journal — SASA Ayurveda Blog",
  description:
    "Read educational articles on mindful daily routines, seasonal Ayurvedic habits, and botanical care from SASA Ayurveda.",
};

export default async function BlogIndexPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; category?: string }>;
}) {
  const params = await searchParams;
  const pageNum = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);
  const activeCategory = params.category?.trim() || undefined;

  const data = isDatabaseConfigured()
    ? await defaultCmsService.listPublishedBlogPosts({
        page: pageNum,
        limit: 9,
        category: activeCategory,
      })
    : { items: [], total: 0, page: 1, limit: 9, totalPages: 1, categories: [] };

  return (
    <div>
      <section className="border-b border-[#C6A15B]/35 bg-[#12372A] py-10 text-[#FAF7EF] sm:py-14">
        <PageContainer>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#E8D09B]">
            Editorial &amp; Education
          </p>
          <h1 className="mt-2 font-serif text-3xl font-semibold text-[#FAF7EF] sm:text-4xl">
            Wellness Journal
          </h1>
          <p lang="hi" className="mt-1.5 text-base font-medium text-[#E8D09B]">
            आयुर्वेदिक जीवनशैली एवं स्वास्थ्य लेख
          </p>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#D6E1DB] sm:text-base">
            Thoughtful reading on classical Ayurvedic habits, seasonal wellness routines, and
            everyday botanical care.
          </p>
        </PageContainer>
      </section>

      <SectionBand tone="ivory" className="py-10 sm:py-14">
        <PageContainer>
          <Breadcrumbs
            items={[
              { label: "Home", href: "/" },
              { label: "Wellness Journal" },
            ]}
            className="mb-6"
          />

          {/* Category filter pills */}
          {data.categories.length > 0 && (
            <nav
              aria-label="Filter articles by category"
              className="mb-8 flex flex-wrap gap-2"
            >
              <Link
                href="/blog"
                aria-current={!activeCategory ? "page" : undefined}
                className={`inline-flex min-h-10 items-center rounded-full border px-4 text-xs font-semibold transition-colors ${
                  !activeCategory
                    ? "border-[#12372A] bg-[#12372A] text-[#FAF7EF]"
                    : "border-[#D8CEB6] bg-white text-[#202820] hover:border-[#12372A]"
                }`}
              >
                All Articles
              </Link>
              {data.categories.map((cat) => {
                const selected =
                  activeCategory?.toLowerCase() === cat.toLowerCase();
                return (
                  <Link
                    key={cat}
                    href={`/blog?category=${encodeURIComponent(cat)}`}
                    aria-current={selected ? "page" : undefined}
                    className={`inline-flex min-h-10 items-center rounded-full border px-4 text-xs font-semibold transition-colors ${
                      selected
                        ? "border-[#12372A] bg-[#12372A] text-[#FAF7EF]"
                        : "border-[#D8CEB6] bg-white text-[#202820] hover:border-[#12372A]"
                    }`}
                  >
                    {cat}
                  </Link>
                );
              })}
            </nav>
          )}

          {data.items.length === 0 ? (
            <div className="rounded-[12px] border border-[#E4DCC8] bg-white p-10 text-center">
              <BookOpen className="mx-auto h-9 w-9 text-[#8A6A28]" aria-hidden="true" />
              <h2 className="mt-3 font-serif text-2xl font-semibold text-[#12372A]">
                No articles published in this view yet
              </h2>
              <p className="mt-2 text-sm text-[#4F584F]">
                Check back soon for seasonal wellness essays and Ayurvedic routine guides.
              </p>
              {activeCategory && (
                <div className="mt-5">
                  <ButtonLink href="/blog" variant="secondary" size="md">
                    View All Articles
                  </ButtonLink>
                </div>
              )}
            </div>
          ) : (
            <>
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {data.items.map((post) => (
                  <article
                    key={post.id}
                    className="sasa-product-card flex flex-col overflow-hidden rounded-[12px] border border-[#E4DCC8] bg-white"
                  >
                    <Link
                      href={`/blog/${post.slug}`}
                      className="block aspect-[16/10] overflow-hidden bg-[#F2ECE0]"
                    >
                      <Image
                        src={
                          post.coverImageUrl ??
                          "/images/catalogue/herbal-leaf-jar.svg"
                        }
                        alt={post.title}
                        width={640}
                        height={400}
                        unoptimized={(
                          post.coverImageUrl ??
                          "/images/catalogue/herbal-leaf-jar.svg"
                        ).endsWith(".svg")}
                        className="sasa-product-img h-full w-full object-cover"
                      />
                    </Link>

                    <div className="flex flex-1 flex-col p-5">
                      <div className="flex flex-wrap items-center gap-2">
                        {post.categoryLabel && (
                          <Badge tone="herbal">{post.categoryLabel}</Badge>
                        )}
                        {post.isSyntheticDemo && (
                          <Badge tone="cream">Sample Article</Badge>
                        )}
                      </div>

                      <h2 className="mt-3 font-serif text-xl font-semibold leading-snug text-[#202820]">
                        <Link
                          href={`/blog/${post.slug}`}
                          className="hover:text-[#12372A] hover:underline underline-offset-4"
                        >
                          {post.title}
                        </Link>
                      </h2>

                      {post.titleHi && (
                        <p lang="hi" className="mt-1 text-xs font-medium text-[#4F584F]">
                          {post.titleHi}
                        </p>
                      )}

                      {post.excerpt && (
                        <p className="mt-2.5 flex-1 text-sm leading-relaxed text-[#4F584F] line-clamp-3">
                          {post.excerpt}
                        </p>
                      )}

                      <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#EFE8D8] pt-3 text-xs text-[#4F584F]">
                        <div className="flex items-center gap-3">
                          {post.publishedAt && (
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                              {new Date(post.publishedAt).toLocaleDateString("en-IN", {
                                day: "numeric",
                                month: "short",
                                year: "numeric",
                              })}
                            </span>
                          )}
                          {post.authorName && (
                            <span className="inline-flex items-center gap-1">
                              <User className="h-3.5 w-3.5" aria-hidden="true" />
                              {post.authorName}
                            </span>
                          )}
                        </div>
                        <Link
                          href={`/blog/${post.slug}`}
                          className="inline-flex items-center gap-1 font-semibold text-[#12372A] hover:text-[#426B45]"
                        >
                          Read
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                      </div>
                    </div>
                  </article>
                ))}
              </div>

              {/* Pagination */}
              {data.totalPages > 1 && (
                <nav
                  aria-label="Blog pagination"
                  className="mt-10 flex items-center justify-center gap-3"
                >
                  {data.page > 1 && (
                    <ButtonLink
                      href={`/blog?page=${data.page - 1}${activeCategory ? `&category=${encodeURIComponent(activeCategory)}` : ""}`}
                      variant="secondary"
                      size="sm"
                    >
                      Previous
                    </ButtonLink>
                  )}
                  <span className="text-sm font-medium text-[#4F584F]">
                    Page {data.page} of {data.totalPages}
                  </span>
                  {data.page < data.totalPages && (
                    <ButtonLink
                      href={`/blog?page=${data.page + 1}${activeCategory ? `&category=${encodeURIComponent(activeCategory)}` : ""}`}
                      variant="secondary"
                      size="sm"
                    >
                      Next
                    </ButtonLink>
                  )}
                </nav>
              )}
            </>
          )}
        </PageContainer>
      </SectionBand>
    </div>
  );
}
