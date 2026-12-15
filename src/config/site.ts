/**
 * Non-secret storefront baseline configuration & verified public contact metadata.
 * Analytics IDs are disabled by default in development and testing (Gate B Policy).
 */
export const SITE_CONFIG = {
  brandName: "SASA Ayurveda",
  brandTaglineHi: "प्राचीन आयुर्वेद की शक्ति, आधुनिक विज्ञान के साथ",
  brandTaglineEn: "Authentic Ayurvedic formulations crafted for mindful everyday wellness.",
  domain: "https://sasaayurveda.com",
  legalEntityNote: "Kevlam Hi Guru Kirpa Pharmaceuticals Pvt. Ltd. (legal title pending final client sign-off)",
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
    { label: "Shop", href: "/#featured-product", pendingGate: "Gate C" },
    { label: "Categories", href: "/#categories", pendingGate: "Gate C" },
    { label: "How It Works", href: "/how-it-works" },
    { label: "About Us", href: "/#brand-story", pendingGate: "Gate D" },
    { label: "Wellness Journal", href: "/#wellness-journal", pendingGate: "Gate D" },
    { label: "Contact", href: "/#partner-contact", pendingGate: "Gate D" },
  ],
  categoriesPreview: [
    {
      slug: "digestive-care",
      name: "Digestive Care",
      nameHi: "पाचन देखभाल",
      description: "Traditional botanical formulations supporting daily digestive comfort and gut balance.",
      itemNote: "1 audited product (verification pending)",
    },
    {
      slug: "general-wellness",
      name: "General Wellness",
      nameHi: "दैनिक स्वास्थ्य",
      description: "Foundational herbal routines designed to complement balanced everyday living.",
      itemNote: "Client catalogue pending (Gate G)",
    },
    {
      slug: "ortho-care",
      name: "Ortho Care",
      nameHi: "जोड़ों की देखभाल",
      description: "Classical Ayurvedic care tailored for active mobility and musculoskeletal comfort.",
      itemNote: "Client catalogue pending (Gate G)",
    },
    {
      slug: "personal-care",
      name: "Personal Care",
      nameHi: "व्यक्तिगत देखभाल",
      description: "Gentle plant-derived formulations inspired by traditional Ayurvedic self-care.",
      itemNote: "Client catalogue pending (Gate G)",
    },
    {
      slug: "womens-health",
      name: "Women's Health",
      nameHi: "महिला स्वास्थ्य",
      description: "Thoughtfully curated Ayurvedic wellness support across life stages.",
      itemNote: "Client catalogue pending (Gate G)",
    },
  ],
} as const;

export function buildWhatsAppUrl(prefillMessage?: string): string {
  if (!prefillMessage) {
    return SITE_CONFIG.contact.whatsappBaseUrl;
  }
  return `${SITE_CONFIG.contact.whatsappBaseUrl}?text=${encodeURIComponent(prefillMessage)}`;
}
