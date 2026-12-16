import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, Calendar, User } from "lucide-react";
import { SafeMarkdownRenderer } from "@/components/cms/safe-markdown-renderer";
import { Badge } from "@/components/ui/badge";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { PageContainer, SectionBand } from "@/components/ui/container";
import { defaultCmsService } from "@/server/services/cms.service";
import { isDatabaseConfigured } from "@/server/db/prisma";

export const dynamic = "force-dynamic";

type PageProps = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  if (!isDatabaseConfigured()) {
    return { title: "Wellness Journal — SASA Ayurveda" };
  }
  const found = await defaultCmsService.getPublishedBlogPostBySlug(slug);
  if (!found) {
    return { title: "Article Not Found — SASA Ayurveda" };
  }
  return {
    title: found.post.metaTitle ?? `${found.post.title} — SASA Ayurveda Journal`,
    description:
      found.post.metaDescription ??
      found.post.excerpt ??
      "Ayurvedic lifestyle and botanical wellness reading from SASA Ayurveda.",
  };
}

export default async function BlogDetailPage({ params }: PageProps) {
  const { slug } = await params;
  if (!isDatabaseConfigured()) {
    notFound();
  }

  const found = await defaultCmsService.getPublishedBlogPostBySlug(slug);
  if (!found) {
    notFound();
  }

  const { post, relatedPosts } = found;

  return (
    <div>
      <section className="border-b border-[#C6A15B]/35 bg-[#12372A] py-10 text-[#FAF7EF] sm:py-14">
        <PageContainer size="narrow">
          <div className="flex flex-wrap items-center gap-2">
            {post.categoryLabel && (
              <span className="rounded-[4px] border border-[#C6A15B]/50 bg-[#0D291F] px-2.5 py-0.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#E8D09B]">
                {post.categoryLabel}
              </span>
            )}
            {post.isSyntheticDemo && (
              <span className="rounded-[4px] border border-[#3D6A57] bg-[#1D4E3C] px-2.5 py-0.5 text-xs font-medium text-[#D6E1DB]">
                Sample Editorial Article
              </span>
            )}
          </div>

          <h1 className="mt-3 font-serif text-3xl font-semibold leading-tight text-[#FAF7EF] sm:text-4xl">
            {post.title}
          </h1>
          {post.titleHi && (
            <p lang="hi" className="mt-2 text-base font-medium text-[#E8D09B] sm:text-lg">
              {post.titleHi}
            </p>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-[#D6E1DB]">
            {post.publishedAt && (
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-[#E8D09B]" aria-hidden="true" />
                {new Date(post.publishedAt).toLocaleDateString("en-IN", {
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                })}
              </span>
            )}
            {post.authorName && (
              <span className="inline-flex items-center gap-1.5">
                <User className="h-3.5 w-3.5 text-[#E8D09B]" aria-hidden="true" />
                {post.authorName}
              </span>
            )}
          </div>
        </PageContainer>
      </section>

      <SectionBand tone="ivory" className="py-10 sm:py-14">
        <PageContainer size="narrow">
          <Breadcrumbs
            items={[
              { label: "Home", href: "/" },
              { label: "Wellness Journal", href: "/blog" },
              { label: post.title },
            ]}
            className="mb-7"
          />

          <article className="overflow-hidden rounded-[12px] border border-[#E4DCC8] bg-white">
            {post.coverImageUrl && (
              <div className="aspect-[16/9] bg-[#F2ECE0]">
                <Image
                  src={post.coverImageUrl}
                  alt={post.title}
                  width={960}
                  height={540}
                  unoptimized={post.coverImageUrl.endsWith(".svg")}
                  priority
                  className="h-full w-full object-cover"
                />
              </div>
            )}

            <div className="p-6 sm:p-10 space-y-6">
              {post.excerpt && (
                <p className="border-l-3 border-[#C6A15B] pl-4 text-base font-medium leading-relaxed text-[#12372A]">
                  {post.excerpt}
                </p>
              )}

              <SafeMarkdownRenderer markdown={post.bodyMarkdown} lang="en" />

              {post.bodyMarkdownHi && (
                <div className="border-t border-[#E4DCC8] pt-6">
                  <SafeMarkdownRenderer markdown={post.bodyMarkdownHi} lang="hi" />
                </div>
              )}

              <p className="rounded-[8px] border border-[#E4DCC8] bg-[#FAF7EF] p-4 text-xs leading-relaxed text-[#4F584F]">
                <strong className="font-semibold text-[#202820]">Educational Note:</strong>{" "}
                Articles in the SASA Ayurveda Wellness Journal share general lifestyle and
                botanical context only and do not constitute medical diagnosis or treatment advice.
              </p>
            </div>
          </article>

          <div className="mt-6">
            <Link
              href="/blog"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#12372A] underline decoration-[#C6A15B] underline-offset-4 hover:text-[#426B45]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to all articles
            </Link>
          </div>

          {relatedPosts.length > 0 && (
            <section className="mt-12 border-t border-[#E4DCC8] pt-10">
              <h2 className="font-serif text-2xl font-semibold text-[#12372A]">
                Related Articles
              </h2>
              <div className="mt-5 grid gap-5 sm:grid-cols-3">
                {relatedPosts.map((rel) => (
                  <Link
                    key={rel.id}
                    href={`/blog/${rel.slug}`}
                    className="group flex flex-col justify-between rounded-[10px] border border-[#E4DCC8] bg-white p-5 transition-colors hover:border-[#12372A]"
                  >
                    <div>
                      {rel.categoryLabel && (
                        <Badge tone="cream">{rel.categoryLabel}</Badge>
                      )}
                      <h3 className="mt-2.5 font-serif text-base font-semibold text-[#202820] group-hover:text-[#12372A]">
                        {rel.title}
                      </h3>
                    </div>
                    <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[#355838]">
                      Read article
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </PageContainer>
      </SectionBand>
    </div>
  );
}
