import type { ReactNode } from "react";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { PageContainer, SectionBand } from "@/components/ui/container";
import { SafeMarkdownRenderer } from "@/components/cms/safe-markdown-renderer";
import type { CmsPageDTO } from "@/types/content";

interface CmsPageShellProps {
  eyebrow: string;
  breadcrumbLabel: string;
  page: CmsPageDTO | null;
  fallbackTitle: string;
  fallbackTitleHi?: string;
  fallbackSubtitle: string;
  fallbackBodyMarkdown?: string;
  sidebar?: ReactNode;
  afterContent?: ReactNode;
}

export function CmsPageShell({
  eyebrow,
  breadcrumbLabel,
  page,
  fallbackTitle,
  fallbackTitleHi,
  fallbackSubtitle,
  fallbackBodyMarkdown,
  sidebar,
  afterContent,
}: CmsPageShellProps) {
  const title = page?.title ?? fallbackTitle;
  const titleHi = page?.titleHi ?? fallbackTitleHi;
  const subtitle = page?.subtitle ?? fallbackSubtitle;
  const bodyMarkdown = page?.bodyMarkdown ?? fallbackBodyMarkdown ?? "";

  return (
    <div>
      {/* Deep Forest Editorial Band */}
      <section className="border-b border-[#C6A15B]/35 bg-[#12372A] py-10 text-[#FAF7EF] sm:py-14">
        <PageContainer>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#E8D09B]">
            {eyebrow}
          </p>
          <h1 className="mt-2.5 max-w-3xl font-serif text-3xl font-semibold leading-tight text-[#FAF7EF] sm:text-4xl lg:text-[2.65rem]">
            {title}
          </h1>
          {titleHi && (
            <p lang="hi" className="mt-2 text-base font-medium text-[#E8D09B] sm:text-lg">
              {titleHi}
            </p>
          )}
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#D6E1DB] sm:text-base">
            {subtitle}
          </p>
        </PageContainer>
      </section>

      <SectionBand tone="ivory" className="py-10 sm:py-14">
        <PageContainer>
          <Breadcrumbs
            items={[
              { label: "Home", href: "/" },
              { label: breadcrumbLabel },
            ]}
            className="mb-7"
          />

          <div
            className={
              sidebar
                ? "grid gap-8 lg:grid-cols-12 lg:items-start"
                : "mx-auto max-w-3xl"
            }
          >
            <div className={sidebar ? "lg:col-span-5 space-y-6" : "space-y-6"}>
              {bodyMarkdown && (
                <article className="rounded-[12px] border border-[#E4DCC8] bg-white p-6 sm:p-8 space-y-6">
                  <SafeMarkdownRenderer markdown={bodyMarkdown} lang="en" />
                  {page?.bodyMarkdownHi && (
                    <div className="border-t border-[#E4DCC8] pt-6">
                      <SafeMarkdownRenderer markdown={page.bodyMarkdownHi} lang="hi" />
                    </div>
                  )}
                </article>
              )}
              {afterContent}
            </div>

            {sidebar && <div className="lg:col-span-7">{sidebar}</div>}
          </div>
        </PageContainer>
      </SectionBand>
    </div>
  );
}
