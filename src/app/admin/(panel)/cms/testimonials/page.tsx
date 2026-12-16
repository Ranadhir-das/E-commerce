import type { Metadata } from "next";
import { AdminPageHeader } from "@/components/admin/admin-primitives";
import { TestimonialsManager } from "@/components/admin/testimonials-manager";
import { defaultAdminContentService } from "@/server/services/admin-content.service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Testimonials",
};

export default async function AdminTestimonialsPage() {
  const testimonials = await defaultAdminContentService.listTestimonials();

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Testimonials Governance"
        subtitle="Manage customer testimonials with mandatory consent and client verification checks before storefront publication."
      />
      <TestimonialsManager initialItems={testimonials} />
    </div>
  );
}
