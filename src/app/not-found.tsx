import { PageContainer } from "@/components/ui/container";
import { ButtonLink } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="flex min-h-[70vh] items-center bg-[#FBF9F4] py-16">
      <PageContainer size="narrow" className="text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#73571E]">
          HTTP 404
        </p>
        <h1 className="mt-3 text-3xl sm:text-4xl font-semibold text-[#292D28]">
          Page Not Found
        </h1>
        <p className="mx-auto mt-3 max-w-md text-sm sm:text-base text-[#525951]">
          The page you requested could not be found. Return to the SASA Ayurveda homepage
          preview to continue browsing.
        </p>
        <div className="mt-6 flex justify-center">
          <ButtonLink href="/" variant="primary" size="md">
            Back to Home
          </ButtonLink>
        </div>
      </PageContainer>
    </main>
  );
}
