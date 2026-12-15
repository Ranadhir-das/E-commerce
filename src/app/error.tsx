"use client";

import { PageContainer } from "@/components/ui/container";
import { Button } from "@/components/ui/button";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="flex min-h-[70vh] items-center bg-[#FBF9F4] py-16">
      <PageContainer size="narrow" className="text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#A61C1C]">
          Application Error
        </p>
        <h1 className="mt-3 text-3xl font-semibold text-[#292D28]">
          Something went wrong
        </h1>
        <p className="mx-auto mt-3 max-w-md text-sm text-[#525951]">
          An unexpected error occurred while rendering this page. Please try again.
        </p>
        <div className="mt-6 flex justify-center">
          <Button variant="primary" size="md" onClick={reset}>
            Try Again
          </Button>
        </div>
      </PageContainer>
    </main>
  );
}
