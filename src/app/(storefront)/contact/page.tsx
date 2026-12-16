import type { Metadata } from "next";
import Link from "next/link";
import { Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import { EnquiryForm } from "@/components/enquiries/enquiry-form";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { ButtonLink } from "@/components/ui/button";
import { PageContainer, SectionBand } from "@/components/ui/container";
import { defaultStoreSettingsService } from "@/server/services/store-settings.service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Contact Us — SASA Ayurveda",
  description:
    "Reach SASA Ayurveda in Kareli, Madhya Pradesh by phone, email, WhatsApp, or our online contact enquiry form.",
};

export default async function ContactPage() {
  const settings = await defaultStoreSettingsService.getPublicStoreSettings();
  const whatsappUrl = `${settings.whatsappBaseUrl}?text=${encodeURIComponent(
    `Hello ${settings.storeName}, I would like to speak with your support team.`,
  )}`;

  return (
    <div>
      <section className="border-b border-[#C6A15B]/35 bg-[#12372A] py-10 text-[#FAF7EF] sm:py-14">
        <PageContainer>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#E8D09B]">
            Customer Care
          </p>
          <h1 className="mt-2 font-serif text-3xl font-semibold text-[#FAF7EF] sm:text-4xl">
            Contact SASA Ayurveda
          </h1>
          <p lang="hi" className="mt-1.5 text-base font-medium text-[#E8D09B]">
            हमसे संपर्क करें
          </p>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#D6E1DB] sm:text-base">
            Have questions about a formulation, pack size, or business enquiry? Write to us using
            the form below or connect directly with our Kareli office.
          </p>
        </PageContainer>
      </section>

      <SectionBand tone="ivory" className="py-10 sm:py-14">
        <PageContainer>
          <Breadcrumbs
            items={[
              { label: "Home", href: "/" },
              { label: "Contact Us" },
            ]}
            className="mb-7"
          />

          <div className="grid gap-8 lg:grid-cols-12 lg:items-start">
            {/* Direct Contact Details */}
            <div className="space-y-6 lg:col-span-5">
              <div className="rounded-[12px] border border-[#E4DCC8] bg-white p-6 sm:p-8 space-y-5">
                <h2 className="font-serif text-2xl font-semibold text-[#12372A]">
                  Direct Contact Details
                </h2>

                <address className="space-y-4 text-sm not-italic text-[#2F372F]">
                  <div className="flex items-start gap-3">
                    <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F4EFDF] text-[#12372A]">
                      <Phone className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#73571E]">
                        Phone &amp; WhatsApp
                      </p>
                      <a
                        href={settings.phoneHref}
                        className="mt-0.5 block font-medium text-[#202820] hover:text-[#12372A] hover:underline"
                      >
                        {settings.contactPhone}
                      </a>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F4EFDF] text-[#12372A]">
                      <Mail className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#73571E]">
                        Email
                      </p>
                      <a
                        href={`mailto:${settings.contactEmail}`}
                        className="mt-0.5 block break-all font-medium text-[#202820] hover:text-[#12372A] hover:underline"
                      >
                        {settings.contactEmail}
                      </a>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F4EFDF] text-[#12372A]">
                      <MapPin className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#73571E]">
                        Office Address
                      </p>
                      <p className="mt-0.5 leading-relaxed text-[#4F584F]">
                        {settings.contactAddress}
                      </p>
                      {settings.businessHours ? (
                        <p className="mt-1.5 text-xs font-medium text-[#5E5238]">
                          Business Hours: {settings.businessHours}
                        </p>
                      ) : null}
                    </div>
                  </div>
                </address>

                <div className="pt-2">
                  <ButtonLink
                    href={whatsappUrl}
                    external
                    variant="gold"
                    size="md"
                    className="w-full"
                  >
                    <MessageCircle className="h-4 w-4" aria-hidden="true" />
                    Chat on WhatsApp
                  </ButtonLink>
                </div>
              </div>

              <div className="rounded-[12px] border border-[#E4DCC8] bg-[#F4EFDF]/60 p-6 space-y-3">
                <h2 className="font-serif text-lg font-semibold text-[#12372A]">
                  Dedicated Business Enquiries
                </h2>
                <p className="text-sm text-[#4F584F]">
                  Looking for retail dealership, partnership, or career opportunities? Use our
                  dedicated enquiry pages so your request reaches the right desk:
                </p>
                <ul className="flex flex-wrap gap-x-4 gap-y-2 text-sm font-medium">
                  <li>
                    <Link
                      href="/dealership"
                      className="text-[#12372A] underline decoration-[#C6A15B] underline-offset-4"
                    >
                      Dealership
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/network-marketing"
                      className="text-[#12372A] underline decoration-[#C6A15B] underline-offset-4"
                    >
                      Network Marketing
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/careers"
                      className="text-[#12372A] underline decoration-[#C6A15B] underline-offset-4"
                    >
                      Careers
                    </Link>
                  </li>
                </ul>
              </div>
            </div>

            {/* General Enquiry Form */}
            <div className="lg:col-span-7">
              <EnquiryForm
                enquiryType="GENERAL"
                heading="Send Us a Message"
                description="Share your question below. Our team reviews all messages and replies via email or phone."
                submitLabel="Send Enquiry"
              />
            </div>
          </div>
        </PageContainer>
      </SectionBand>
    </div>
  );
}
