import type { PrismaClient } from "@/generated/prisma/client";

/**
 * Repeatable, idempotent development/test CMS content fixtures for Gate D.
 *
 * Compliance safeguards:
 * - Zero fabricated medical/disease cure claims, certifications, or dosages.
 * - Zero fabricated customer testimonials or fake ratings (only unapproved/draft
 *   records exist to verify public exclusion).
 * - All 5 legal policy pages remain strictly in DRAFT until client-approved legal
 *   copy is supplied; public routes display an honest pending-publication notice.
 * - Sample wellness articles are flagged `isSyntheticDemo = true` for safe removal
 *   before client delivery via `clearSyntheticDemoContent()`.
 */

export async function seedDevContent(prisma: PrismaClient): Promise<{
  cmsPagesCount: number;
  blogPostsCount: number;
  faqsCount: number;
  bannersCount: number;
  testimonialsCount: number;
}> {
  const now = new Date();

  const cmsPages = [
    {
      slug: "about",
      title: "About SASA Ayurveda",
      titleHi: "सासा आयुर्वेद का परिचय",
      subtitle:
        "Rooted in Kareli, Madhya Pradesh, SASA Ayurveda is dedicated to transparent Ayurvedic formulations and attentive everyday wellness care.",
      subtitleHi:
        "करेली, मध्य प्रदेश से संचालित सासा आयुर्वेद पारदर्शी आयुर्वेदिक उत्पादों और जिम्मेदार देखभाल के लिए प्रतिबद्ध है।",
      bodyMarkdown: `## Our Approach to Everyday Ayurveda

SASA Ayurveda serves customers from Kareli, District Narsinghpur, Madhya Pradesh, focusing on classical botanical traditions paired with transparent, modern online shopping.

## What You Can Expect From Our Store

- **Honest Pack Labelling:** Every published formulation displays exact pack sizes, MRP, selling price, and live stock availability.
- **Mindful Guidance:** Our team is directly reachable via phone, email, and WhatsApp for product questions or partnership enquiries.
- **Responsible Wellness:** Ayurvedic supplements support daily lifestyle balance and are never marketed as miracle cures.

> "प्राचीन आयुर्वेद की शक्ति, आधुनिक विज्ञान के साथ"

Visit our [Formulations Catalogue](/shop) or reach out through our [Contact Page](/contact) whenever you need personal assistance.`,
      bodyMarkdownHi: `## सासा आयुर्वेद का दृष्टिकोण

करेली (जिला नरसिंहपुर, मध्य प्रदेश) में स्थित सासा आयुर्वेद पारदर्शी उत्पाद जानकारी, स्पष्ट मूल्य निर्धारण और भरोसेमंद ग्राहक सहायता प्रदान करने के लिए समर्पित है।`,
      isPolicy: false,
      isSyntheticDemo: false,
      status: "PUBLISHED" as const,
      publishedAt: now,
      metaTitle: "About SASA Ayurveda — Authentic Ayurvedic Wellness",
      metaDescription:
        "Learn about SASA Ayurveda in Kareli, Madhya Pradesh and our commitment to transparent Ayurvedic formulations.",
    },
    {
      slug: "how-it-works",
      title: "How SASA Ayurveda Formulations Support Everyday Care",
      titleHi: "सासा आयुर्वेद कैसे कार्य करता है",
      subtitle:
        "Clear botanical labelling, consistent daily habits, and qualified guidance before every purchase.",
      subtitleHi:
        "स्पष्ट उत्पाद जानकारी, नियमित दिनचर्या और उचित मार्गदर्शन के साथ दैनिक आयुर्वेदिक देखभाल।",
      bodyMarkdown: `## 1. Transparent Product Information

Before adding any pack to your shopping bag, you can review the pack size, MRP, selling price, live stock status, and available product documentation directly on the product page.

## 2. Mindful Daily Consistency

Traditional Ayurvedic routines are designed to complement balanced meals, hydration, restful sleep, and steady daily habits rather than overnight promises.

## 3. Responsible Consultation

If you are pregnant, nursing, managing an existing health condition, or taking prescription medication, please consult a qualified healthcare practitioner before starting any herbal routine.

Explore [All Formulations](/shop) or check our [Frequently Asked Questions](/faq) for additional details.`,
      bodyMarkdownHi: `## नियमित और जिम्मेदार उपयोग

आयुर्वेदिक उत्पाद संतुलित आहार और नियमित जीवनशैली के साथ सर्वोत्तम सहयोग प्रदान करते हैं। किसी भी पूर्व चिकित्सा स्थिति की अवस्था में योग्य चिकित्सक से परामर्श अवश्य लें।`,
      isPolicy: false,
      isSyntheticDemo: false,
      status: "PUBLISHED" as const,
      publishedAt: now,
      metaTitle: "How It Works — SASA Ayurveda",
      metaDescription:
        "Understand how SASA Ayurveda formulations fit into mindful everyday wellness routines.",
    },
    {
      slug: "dealership",
      title: "Dealership & Distribution Enquiry",
      titleHi: "डीलरशिप एवं वितरण पूछताछ",
      subtitle:
        "Partner with SASA Ayurveda to stock botanical formulations in your pharmacy, retail wellness store, or regional distribution channel.",
      subtitleHi: null,
      bodyMarkdown: `## Retail & Regional Distribution Partnerships

SASA Ayurveda welcomes enquiries from pharmacies, Ayurvedic retail outlets, and regional distributors across India.

## Enquiry Process

1. Complete the enquiry form with your firm details, city, state, and territory of interest.
2. Our trade desk reviews your enquiry and reaches out directly to share current product catalogues, documentation requirements, and commercial terms.

*All territory allocations, pricing structures, and minimum order quantities are confirmed offline directly with SASA Ayurveda.*`,
      bodyMarkdownHi: null,
      isPolicy: false,
      isSyntheticDemo: false,
      status: "PUBLISHED" as const,
      publishedAt: now,
      metaTitle: "Dealership & Distribution Enquiry — SASA Ayurveda",
      metaDescription:
        "Enquire about retail dealership and distribution opportunities with SASA Ayurveda.",
    },
    {
      slug: "network-marketing",
      title: "Network Marketing Enquiry",
      titleHi: "नेटवर्क मार्केटिंग पूछताछ",
      subtitle:
        "Submit an informational enquiry to connect with our team regarding community outreach and direct-selling opportunities.",
      subtitleHi: null,
      bodyMarkdown: `## Direct Outreach & Partnership Enquiries

If you are interested in sharing SASA Ayurveda wellness products within your local region or retail community, please submit an enquiry using the form.

## Transparency Note

- This page serves solely as an **informational enquiry desk**.
- SASA Ayurveda does not make guaranteed earnings claims or operate automated online genealogy or commission portals on this storefront.
- Every submitted enquiry is reviewed individually by our coordination team.`,
      bodyMarkdownHi: null,
      isPolicy: false,
      isSyntheticDemo: false,
      status: "PUBLISHED" as const,
      publishedAt: now,
      metaTitle: "Network Marketing Enquiry — SASA Ayurveda",
      metaDescription:
        "Submit a partnership or direct outreach enquiry to SASA Ayurveda.",
    },
    {
      slug: "careers",
      title: "Careers at SASA Ayurveda",
      titleHi: "सासा आयुर्वेद में करियर",
      subtitle:
        "Express your interest in joining SASA Ayurveda across sales, operations, packaging, and customer support.",
      subtitleHi: null,
      bodyMarkdown: `## Join Our Growing Team

Based in Kareli, Madhya Pradesh, SASA Ayurveda values integrity, attentive customer care, and respect for authentic botanical standards.

## How to Submit a Career Enquiry

Use the form on this page to introduce your experience summary, preferred role or department, and location. Our team reviews submissions and reaches out when matching openings arise.

*Initial career enquiries do not require document or resume uploads.*`,
      bodyMarkdownHi: null,
      isPolicy: false,
      isSyntheticDemo: false,
      status: "PUBLISHED" as const,
      publishedAt: now,
      metaTitle: "Careers — SASA Ayurveda",
      metaDescription:
        "Submit a career enquiry to join the SASA Ayurveda team.",
    },
    // 5 Legal Policy Pages — STRICTLY DRAFT until client signs off official legal text!
    {
      slug: "privacy-policy",
      title: "Privacy Policy",
      titleHi: "गोपनीयता नीति",
      subtitle: "Draft privacy policy awaiting client legal approval.",
      subtitleHi: null,
      bodyMarkdown:
        "Draft internal placeholder — pending client legal approval before publication.",
      bodyMarkdownHi: null,
      isPolicy: true,
      isSyntheticDemo: false,
      status: "DRAFT" as const,
      publishedAt: null,
      metaTitle: "Privacy Policy — SASA Ayurveda",
      metaDescription: "SASA Ayurveda privacy policy.",
    },
    {
      slug: "terms",
      title: "Terms & Conditions",
      titleHi: "नियम एवं शर्तें",
      subtitle: "Draft terms and conditions awaiting client legal approval.",
      subtitleHi: null,
      bodyMarkdown:
        "Draft internal placeholder — pending client legal approval before publication.",
      bodyMarkdownHi: null,
      isPolicy: true,
      isSyntheticDemo: false,
      status: "DRAFT" as const,
      publishedAt: null,
      metaTitle: "Terms & Conditions — SASA Ayurveda",
      metaDescription: "SASA Ayurveda terms and conditions.",
    },
    {
      slug: "shipping-policy",
      title: "Shipping Policy",
      titleHi: "शिपिंग नीति",
      subtitle: "Draft shipping policy awaiting verified logistics and charge approval.",
      subtitleHi: null,
      bodyMarkdown:
        "Draft internal placeholder — pending verified client shipping terms before publication.",
      bodyMarkdownHi: null,
      isPolicy: true,
      isSyntheticDemo: false,
      status: "DRAFT" as const,
      publishedAt: null,
      metaTitle: "Shipping Policy — SASA Ayurveda",
      metaDescription: "SASA Ayurveda shipping policy.",
    },
    {
      slug: "cancellation-policy",
      title: "Cancellation Policy",
      titleHi: "रद्दीकरण नीति",
      subtitle: "Draft cancellation policy awaiting client approval.",
      subtitleHi: null,
      bodyMarkdown:
        "Draft internal placeholder — pending client cancellation window approval before publication.",
      bodyMarkdownHi: null,
      isPolicy: true,
      isSyntheticDemo: false,
      status: "DRAFT" as const,
      publishedAt: null,
      metaTitle: "Cancellation Policy — SASA Ayurveda",
      metaDescription: "SASA Ayurveda cancellation policy.",
    },
    {
      slug: "refund-policy",
      title: "Refund & Return Policy",
      titleHi: "रिफंड एवं रिटर्न नीति",
      subtitle: "Draft refund and return policy awaiting client approval.",
      subtitleHi: null,
      bodyMarkdown:
        "Draft internal placeholder — pending client return and refund policy approval before publication.",
      bodyMarkdownHi: null,
      isPolicy: true,
      isSyntheticDemo: false,
      status: "DRAFT" as const,
      publishedAt: null,
      metaTitle: "Refund & Return Policy — SASA Ayurveda",
      metaDescription: "SASA Ayurveda refund and return policy.",
    },
    // Draft & Archived CMS fixtures verifying public exclusion
    {
      slug: "sample-unpublished-cms-draft",
      title: "Unpublished Draft Page Fixture",
      titleHi: null,
      subtitle: "Must never be visible via public CMS routes.",
      subtitleHi: null,
      bodyMarkdown: "Internal draft fixture for automated visibility verification.",
      bodyMarkdownHi: null,
      isPolicy: false,
      isSyntheticDemo: true,
      status: "DRAFT" as const,
      publishedAt: null,
      metaTitle: null,
      metaDescription: null,
    },
    {
      slug: "sample-archived-cms-page",
      title: "Archived Page Fixture",
      titleHi: null,
      subtitle: "Must never be visible via public CMS routes.",
      subtitleHi: null,
      bodyMarkdown: "Archived fixture for automated visibility verification.",
      bodyMarkdownHi: null,
      isPolicy: false,
      isSyntheticDemo: true,
      status: "ARCHIVED" as const,
      publishedAt: null,
      metaTitle: null,
      metaDescription: null,
    },
  ];

  for (const page of cmsPages) {
    await prisma.cmsPage.upsert({
      where: { slug: page.slug },
      update: page,
      create: page,
    });
  }

  const blogPosts = [
    {
      slug: "sample-morning-ayurvedic-habits",
      title: "Five Calm Morning Habits Inspired by Classical Dinacharya",
      titleHi: "दिनचर्या से प्रेरित पाँच सरल प्रातःकालीन आदतें",
      excerpt:
        "Simple, steady morning rhythms—hydration, unhurried breathing, and consistent meal timing—that anchor everyday balance.",
      excerptHi:
        "सुबह के शांत और नियमित अभ्यास जो पूरे दिन की संतुलित जीवनशैली का आधार बनते हैं।",
      bodyMarkdown: `## Building a Gentle Morning Rhythm

In classical Ayurvedic texts, *Dinacharya* refers to observing calm, repeatable daily habits that align with natural daylight cycles.

### Simple Daily Anchors

1. **Consistent Wake Timing:** Starting the morning around the same hour supports steadier energy across the day.
2. **Warm Hydration:** Many traditional households begin with a glass of plain warm water before breakfast.
3. **Unhurried Breathing:** Spending five quiet minutes on slow nasal breathing encourages calm focus before screens and schedules begin.
4. **Fresh, Warm Meals:** Preferring freshly prepared meals at predictable times complements mindful digestion.

*This sample editorial article shares general lifestyle context only and does not provide medical advice.*`,
      bodyMarkdownHi: `## संतुलित प्रातःकालीन दिनचर्या

आयुर्वेदिक परंपरा में नियमित समय पर उठना, गुनगुना जल पीना और शांत श्वास अभ्यास दैनिक संतुलन के सरल स्तंभ माने जाते हैं।`,
      coverImageUrl: "/images/catalogue/amber-apothecary-bottle.svg",
      authorName: "SASA Editorial Team",
      categoryLabel: "Daily Routines",
      isSyntheticDemo: true,
      status: "PUBLISHED" as const,
      publishedAt: new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000),
      metaTitle: "Morning Habits Inspired by Dinacharya — SASA Ayurveda Journal",
      metaDescription:
        "Sample editorial guide to calm, repeatable Ayurvedic morning habits.",
    },
    {
      slug: "sample-understanding-botanical-labels",
      title: "How to Read Pack Labels, Pack Sizes & Storage Guidance",
      titleHi: "आयुर्वेदिक उत्पाद लेबल और संग्रहण निर्देश कैसे पढ़ें",
      excerpt:
        "A practical buyer checklist for reviewing MRP, net pack weight, storage conditions, and batch details before purchasing.",
      excerptHi:
        "खरीदारी से पहले पैक आकार, मूल्य और संग्रहण निर्देश समझने की सरल मार्गदर्शिका।",
      bodyMarkdown: `## What to Check on Every Botanical Pack

Thoughtful shopping starts with clear product labelling. Whenever you compare herbal powders, capsules, or topical oils, look closely at four essentials:

- **Pack Format & Net Quantity:** Confirm whether the listing is a single jar, capsule bottle, or multi-pack combo.
- **Storage Conditions:** Most dried botanical blends and herbal oils stay freshest in a cool, dry place away from direct sunlight.
- **Usage & Precautions:** Always follow the official packaging label and check suitability with a qualified practitioner if you have special health considerations.
- **Transparent Pricing:** Compare MRP, selling price, and per-pack savings clearly before adding items to your bag.

Explore our [Formulations Catalogue](/shop) to compare single packs and routine combos.`,
      bodyMarkdownHi: `## उत्पाद लेबल की आवश्यक जानकारी

प्रत्येक आयुर्वेदिक पैक पर निवल मात्रा, संग्रहण निर्देश और उपयोग की सावधानियाँ ध्यानपूर्वक पढ़ना लाभदायक होता है।`,
      coverImageUrl: "/images/catalogue/emerald-herbal-jar.svg",
      authorName: "SASA Editorial Team",
      categoryLabel: "Ayurvedic Basics",
      isSyntheticDemo: true,
      status: "PUBLISHED" as const,
      publishedAt: new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000),
      metaTitle: "Reading Ayurvedic Pack Labels — SASA Ayurveda Journal",
      metaDescription:
        "Practical guide to understanding pack sizes, pricing, and storage instructions.",
    },
    {
      slug: "sample-seasonal-routine-transitions",
      title: "Adapting Your Everyday Routine Across Indian Seasons",
      titleHi: "भारतीय ऋतुओं के अनुसार दैनिक दिनचर्या में संतुलन",
      excerpt:
        "Why traditional wellness philosophies pay attention to seasonal shifts in weather, meals, and hydration.",
      excerptHi:
        "मौसम परिवर्तन के अनुसार खान-पान और दिनचर्या में सहज बदलाव का पारंपरिक महत्व।",
      bodyMarkdown: `## Observing Seasonal Shifts (*Ritucharya*)

Across India, summers, monsoons, and winters bring noticeable changes in temperature, humidity, and appetite. Traditional *Ritucharya* encourages gradual, sensible adjustments rather than abrupt changes.

### Practical Everyday Adjustments

- **Warm Months:** Favor lighter freshly cooked foods, steady hydration, and breathable clothing.
- **Monsoon Weeks:** Emphasize clean, freshly boiled water and warm home-cooked meals.
- **Cooler Months:** Nourishing seasonal produce and warm topical oil self-massage (*Abhyanga*) are longstanding household traditions.

*Sample educational content for routine inspiration; consult a qualified practitioner for personal medical guidance.*`,
      bodyMarkdownHi: `## ऋतुचर्या का सरल अभ्यास

ग्रीष्म, वर्षा और शीत ऋतु के अनुसार आहार और विश्राम में सहज संतुलन पारंपरिक भारतीय जीवनशैली का महत्वपूर्ण अंग है।`,
      coverImageUrl: "/images/catalogue/golden-elixir-bottle.svg",
      authorName: "SASA Editorial Team",
      categoryLabel: "Seasonal Wellness",
      isSyntheticDemo: true,
      status: "PUBLISHED" as const,
      publishedAt: new Date(now.getTime() - 9 * 24 * 60 * 60 * 1000),
      metaTitle: "Adapting Daily Routines Across Seasons — SASA Ayurveda Journal",
      metaDescription:
        "Sample article exploring seasonal lifestyle habits in classical Ayurveda.",
    },
    {
      slug: "sample-choosing-single-vs-combo-packs",
      title: "Single Packs vs. Value Combos: Planning Your Monthly Routine",
      titleHi: "सिंगल पैक बनाम वैल्यू कॉम्बो: सही पैक कैसे चुनें",
      excerpt:
        "How to decide between trying a single bottle first or selecting a twin value pack for an established daily routine.",
      excerptHi:
        "नई शुरुआत के लिए सिंगल पैक और नियमित उपयोग के लिए कॉम्बो पैक के बीच चुनाव।",
      bodyMarkdown: `## Choosing the Right Pack Size

When exploring a new botanical product, starting with a **single pack** lets you evaluate format, aroma, and comfort within your daily routine.

Once you know a formulation fits smoothly into your household habits, **value combo packs** offer convenient stock continuity and transparent per-pack savings.

Browse our [Value Combos](/shop?badge=COMBO) or reach out via [Contact Us](/contact) if you have pack-size questions.`,
      bodyMarkdownHi: null,
      coverImageUrl: "/images/catalogue/value-combo-duo.svg",
      authorName: "SASA Editorial Team",
      categoryLabel: "Ayurvedic Basics",
      isSyntheticDemo: true,
      status: "PUBLISHED" as const,
      publishedAt: new Date(now.getTime() - 12 * 24 * 60 * 60 * 1000),
      metaTitle: "Single Packs vs Value Combos — SASA Ayurveda Journal",
      metaDescription:
        "Compare single bottles and value combo packs when planning your wellness routine.",
    },
    // Draft & Archived Blog Fixtures (must NEVER appear on /blog or /api/v1/posts)
    {
      slug: "sample-draft-wellness-article",
      title: "Sample Unpublished Draft Article",
      titleHi: null,
      excerpt: "Unpublished draft fixture — must never appear publicly.",
      excerptHi: null,
      bodyMarkdown: "Draft article body for visibility tests.",
      bodyMarkdownHi: null,
      coverImageUrl: null,
      authorName: "SASA Editorial Team",
      categoryLabel: "Daily Routines",
      isSyntheticDemo: true,
      status: "DRAFT" as const,
      publishedAt: null,
      metaTitle: null,
      metaDescription: null,
    },
    {
      slug: "sample-archived-wellness-article",
      title: "Sample Archived Legacy Article",
      titleHi: null,
      excerpt: "Archived fixture — must never appear publicly.",
      excerptHi: null,
      bodyMarkdown: "Archived article body for visibility tests.",
      bodyMarkdownHi: null,
      coverImageUrl: null,
      authorName: "SASA Editorial Team",
      categoryLabel: "Daily Routines",
      isSyntheticDemo: true,
      status: "ARCHIVED" as const,
      publishedAt: null,
      metaTitle: null,
      metaDescription: null,
    },
  ];

  for (const post of blogPosts) {
    await prisma.blogPost.upsert({
      where: { slug: post.slug },
      update: post,
      create: post,
    });
  }

  // Idempotent FAQs (replace seeded non-product FAQs cleanly by question lookup)
  const faqs = [
    {
      category: "Products & Labelling",
      question: "How do I choose the right pack size or variant?",
      questionHi: "मैं सही पैक आकार या वेरिएंट कैसे चुनूं?",
      answer:
        "Each product detail page lists all available pack sizes and value combos along with their individual selling price, MRP, and live stock status. Select any pack option to view its exact details before adding it to your bag.",
      answerHi:
        "प्रत्येक उत्पाद पृष्ठ पर उपलब्ध सभी पैक आकार, मूल्य और स्टॉक स्थिति स्पष्ट रूप से दिखाई जाती है।",
      status: "PUBLISHED" as const,
      isSyntheticDemo: false,
      sortOrder: 1,
    },
    {
      category: "Products & Labelling",
      question: "Are Ayurvedic wellness products a substitute for medical treatment?",
      questionHi: "क्या आयुर्वेदिक उत्पाद चिकित्सकीय उपचार का विकल्प हैं?",
      answer:
        "No. Ayurvedic wellness formulations are not intended to diagnose, treat, cure, or prevent any disease. Always consult a qualified healthcare practitioner if you have an existing health condition, are pregnant, nursing, or taking medication.",
      answerHi:
        "नहीं। आयुर्वेदिक उत्पाद किसी रोग के निदान या उपचार के लिए नहीं हैं। किसी चिकित्सा स्थिति में योग्य चिकित्सक से परामर्श लें।",
      status: "PUBLISHED" as const,
      isSyntheticDemo: false,
      sortOrder: 2,
    },
    {
      category: "Customer Account",
      question: "What happens to my shopping bag when I register or sign in?",
      questionHi: "साइन इन या रजिस्टर करने पर मेरे शॉपिंग बैग का क्या होता है?",
      answer:
        "Items added to your shopping bag before signing in are automatically merged into your customer account cart when you log in or register, subject to current stock availability.",
      answerHi:
        "साइन इन करने से पहले जोड़े गए उत्पाद आपके खाते के कार्ट में स्वतः जुड़ जाते हैं।",
      status: "PUBLISHED" as const,
      isSyntheticDemo: false,
      sortOrder: 3,
    },
    {
      category: "Customer Account",
      question: "Can I save multiple Indian delivery addresses in my account?",
      questionHi: "क्या मैं अपने खाते में एक से अधिक डिलीवरी पते सहेज सकता हूँ?",
      answer:
        "Yes. Once signed in, visit My Account → Saved Addresses to store home, office, or family delivery addresses with 6-digit Indian PIN codes and select a default address.",
      answerHi:
        "हाँ, आप अपने खाते में घर और कार्यालय सहित कई भारतीय डिलीवरी पते सहेज सकते हैं।",
      status: "PUBLISHED" as const,
      isSyntheticDemo: false,
      sortOrder: 4,
    },
    {
      category: "Support & Enquiries",
      question: "How can I enquire about SASA Ayurveda dealership or distribution?",
      questionHi: "डीलरशिप या वितरण के लिए संपर्क कैसे करें?",
      answer:
        "Visit our Dealership Enquiry page and submit your firm details, city, state, and preferred territory. Our trade team reviews enquiries and contacts you directly.",
      answerHi:
        "आप हमारी डीलरशिप पूछताछ पृष्ठ पर फॉर्म भरकर अपनी जानकारी भेज सकते हैं।",
      status: "PUBLISHED" as const,
      isSyntheticDemo: false,
      sortOrder: 5,
    },
    {
      category: "Support & Enquiries",
      question: "How can I reach SASA Ayurveda directly?",
      questionHi: "सासा आयुर्वेद से सीधे संपर्क कैसे करें?",
      answer:
        "You can call or message us on WhatsApp at +91 9685662123, email sasaayurved@gmail.com, or submit a message anytime through our Contact Us page.",
      answerHi:
        "आप हमें +91 9685662123 पर कॉल/व्हाट्सऐप या sasaayurved@gmail.com पर ईमेल कर सकते हैं।",
      status: "PUBLISHED" as const,
      isSyntheticDemo: false,
      sortOrder: 6,
    },
    {
      category: "Internal",
      question: "Sample Unpublished Draft FAQ Fixture",
      questionHi: null,
      answer: "This draft FAQ must never appear on /faq or /api/v1/faqs.",
      answerHi: null,
      status: "DRAFT" as const,
      isSyntheticDemo: true,
      sortOrder: 99,
    },
  ];

  for (const faq of faqs) {
    const existing = await prisma.faq.findFirst({
      where: { question: faq.question },
      select: { id: true },
    });
    if (existing) {
      await prisma.faq.update({ where: { id: existing.id }, data: faq });
    } else {
      await prisma.faq.create({ data: faq });
    }
  }

  // Homepage Hero Banner (1 published + 1 draft fixture)
  const banners = [
    {
      placement: "HERO" as const,
      title: "Rooted in Classical Ayurveda, Crafted for Everyday Balance",
      titleHi: "प्राचीन आयुर्वेद की शक्ति, आधुनिक विज्ञान के साथ",
      subtitle:
        "Explore authentic botanical formulations, single-pack essentials, and curated routine combos designed around transparent ingredients and mindful daily care.",
      subtitleHi: null,
      ctaLabel: "Shop All Formulations",
      ctaUrl: "/shop",
      imageUrl: null,
      mobileImageUrl: null,
      status: "PUBLISHED" as const,
      isSyntheticDemo: false,
      sortOrder: 1,
      startsAt: null,
      endsAt: null,
    },
    {
      placement: "PROMO_STRIP" as const,
      title: "Sample Unpublished Draft Banner",
      titleHi: null,
      subtitle: "Must never appear publicly.",
      subtitleHi: null,
      ctaLabel: "Hidden",
      ctaUrl: "/shop",
      imageUrl: null,
      mobileImageUrl: null,
      status: "DRAFT" as const,
      isSyntheticDemo: true,
      sortOrder: 99,
      startsAt: null,
      endsAt: null,
    },
  ];

  for (const banner of banners) {
    const existing = await prisma.banner.findFirst({
      where: { title: banner.title },
      select: { id: true },
    });
    if (existing) {
      await prisma.banner.update({ where: { id: existing.id }, data: banner });
    } else {
      await prisma.banner.create({ data: banner });
    }
  }

  // Unapproved Testimonial Fixture ONLY — proves unverified testimonials are NEVER published!
  const unapprovedTestimonial = {
    customerName: "Unverified Draft Fixture",
    city: "Sample City",
    rating: 5,
    quote: "Unverified quote awaiting client consent — must NEVER render publicly.",
    quoteHi: null,
    consentRecorded: false,
    isVerifiedClientApproved: false,
    status: "DRAFT" as const,
    sortOrder: 99,
  };

  const existingTest = await prisma.testimonial.findFirst({
    where: { customerName: unapprovedTestimonial.customerName },
    select: { id: true },
  });
  if (existingTest) {
    await prisma.testimonial.update({
      where: { id: existingTest.id },
      data: unapprovedTestimonial,
    });
  } else {
    await prisma.testimonial.create({ data: unapprovedTestimonial });
  }

  return {
    cmsPagesCount: cmsPages.length,
    blogPostsCount: blogPosts.length,
    faqsCount: faqs.length,
    bannersCount: banners.length,
    testimonialsCount: 1,
  };
}

/**
 * Safely removes synthetic demonstration CMS content (`isSyntheticDemo = true`)
 * and unapproved test testimonials prior to client delivery while preserving
 * approved SASA informational pages, FAQs, and real customer data.
 */
export async function clearSyntheticDemoContent(prisma: PrismaClient): Promise<{
  removedPages: number;
  removedPosts: number;
  removedFaqs: number;
  removedBanners: number;
  removedUnverifiedTestimonials: number;
}> {
  const [pages, posts, faqs, banners, testimonials] = await Promise.all([
    prisma.cmsPage.deleteMany({ where: { isSyntheticDemo: true } }),
    prisma.blogPost.deleteMany({ where: { isSyntheticDemo: true } }),
    prisma.faq.deleteMany({ where: { isSyntheticDemo: true } }),
    prisma.banner.deleteMany({ where: { isSyntheticDemo: true } }),
    prisma.testimonial.deleteMany({
      where: {
        isVerifiedClientApproved: false,
        consentRecorded: false,
      },
    }),
  ]);

  return {
    removedPages: pages.count,
    removedPosts: posts.count,
    removedFaqs: faqs.count,
    removedBanners: banners.count,
    removedUnverifiedTestimonials: testimonials.count,
  };
}
