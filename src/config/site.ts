/**
 * Non-secret storefront baseline configuration & verified public contact metadata.
 */
export const SITE_CONFIG = {
  brandName: "SASA Ayurveda",
  brandTaglineHi: "प्राचीन आयुर्वेद की शक्ति, आधुनिक विज्ञान के साथ",
  brandTaglineEn: "Authentic Ayurvedic formulations crafted for mindful everyday wellness.",
  domain: "https://sasaayurveda.com",
  legalEntityNote: "SASA Ayurveda",
  contact: {
    phoneDisplay: "+91 9685662123",
    phoneHref: "tel:+919685662123",
    whatsappNumber: "919685662123",
    whatsappBaseUrl: "https://wa.me/919685662123",
    email: "sasaayurved@gmail.com",
    address:
      "Main Road NH 44, In Front of Krishna Hotel, Kareli, Dist. Narsinghpur, Madhya Pradesh - 487221",
  },
  social: {
    instagram: "https://www.instagram.com/sasaayurvedic/",
    facebook: "https://www.facebook.com/profile.php?id=61578216744837",
  },
  navigation: [
    { label: "Home", href: "/" },
    { label: "Shop", href: "/shop" },
    { label: "About", href: "/about" },
    { label: "Blog", href: "/blog" },
    { label: "FAQ", href: "/faq" },
    { label: "Contact", href: "/contact" },
  ],
  footerCategories: [
    { slug: "digestive-care", name: "Digestive Care" },
    { slug: "daily-wellness", name: "Daily Wellness" },
    { slug: "joint-mobility", name: "Joint & Mobility" },
    { slug: "personal-care", name: "Botanical Personal Care" },
    { slug: "womens-wellness", name: "Women's Wellness" },
  ],
  footerBusinessLinks: [
    { label: "Dealership Enquiry", href: "/dealership" },
    { label: "Network Marketing", href: "/network-marketing" },
    { label: "Careers", href: "/careers" },
    { label: "How It Works", href: "/how-it-works" },
  ],
  footerPolicies: [
    { label: "Privacy Policy", href: "/privacy-policy", slug: "privacy-policy" },
    { label: "Terms & Conditions", href: "/terms", slug: "terms" },
    { label: "Shipping Policy", href: "/shipping-policy", slug: "shipping-policy" },
    {
      label: "Cancellation Policy",
      href: "/cancellation-policy",
      slug: "cancellation-policy",
    },
    { label: "Refund & Return Policy", href: "/refund-policy", slug: "refund-policy" },
  ],
} as const;

export function buildWhatsAppUrl(prefillMessage?: string): string {
  if (!prefillMessage) {
    return SITE_CONFIG.contact.whatsappBaseUrl;
  }
  return `${SITE_CONFIG.contact.whatsappBaseUrl}?text=${encodeURIComponent(prefillMessage)}`;
}
