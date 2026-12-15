import type { PrismaClient } from "@/generated/prisma/client";

export class SeedGuardError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SeedGuardError";
  }
}

/**
 * Strict fail-closed safety guard preventing development/test seed or clear scripts
 * from EVER executing against production or non-local databases.
 */
export function assertSafeSeedEnvironment(
  databaseUrl: string | undefined,
  nodeEnv: string | undefined = process.env.NODE_ENV,
): URL {
  if (nodeEnv === "production") {
    throw new SeedGuardError(
      "Refusing to run development/test seed script when NODE_ENV=production.",
    );
  }
  if (!databaseUrl) {
    throw new SeedGuardError("Target database URL is missing.");
  }

  let parsed: URL;
  try {
    parsed = new URL(databaseUrl);
  } catch {
    throw new SeedGuardError("Target database URL is invalid.");
  }

  if (parsed.protocol !== "postgresql:" && parsed.protocol !== "postgres:") {
    throw new SeedGuardError("Target database URL must use postgresql://.");
  }

  const allowedHosts = new Set(["localhost", "127.0.0.1", "::1"]);
  if (!allowedHosts.has(parsed.hostname)) {
    throw new SeedGuardError(
      `Refusing to seed non-local database host '${parsed.hostname}'.`,
    );
  }

  const dbName = parsed.pathname.replace(/^\//, "");
  if (dbName !== "sasa_ayurveda_dev" && dbName !== "sasa_ayurveda_test") {
    throw new SeedGuardError(
      `Refusing to seed database '${dbName}'. Only sasa_ayurveda_dev and sasa_ayurveda_test are permitted.`,
    );
  }

  return parsed;
}

interface SeedCategoryInput {
  slug: string;
  parentSlug?: string;
  name: string;
  nameHi?: string;
  description: string;
  sortOrder: number;
}

interface SeedVariantInput {
  sku: string;
  packLabel: string;
  packLabelHi?: string;
  isCombo?: boolean;
  mrpPaise: number;
  pricePaise: number;
  stockOnHand: number;
  weightGrams?: number;
  isActive?: boolean;
  sortOrder: number;
}

interface SeedImageInput {
  url: string;
  altText: string;
  isPrimary: boolean;
  sortOrder: number;
}

interface SeedProductInput {
  slug: string;
  categorySlug: string;
  title: string;
  titleHi?: string;
  shortDescription: string;
  description: string;
  descriptionHi?: string;
  disclaimer?: string | null;
  attributesJson?: Record<string, string>;
  badges: string[];
  isFeatured: boolean;
  isSyntheticDemo: boolean;
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  images: SeedImageInput[];
  variants: SeedVariantInput[];
}

const STANDARD_DISCLAIMER =
  "Ayurvedic wellness products are not intended to diagnose, treat, cure, or prevent any disease. Consult a qualified healthcare practitioner before use if you have an existing condition, are pregnant, nursing, or taking medication.";

const SEED_CATEGORIES: SeedCategoryInput[] = [
  {
    slug: "digestive-care",
    name: "Digestive Care",
    nameHi: "पाचन देखभाल",
    description:
      "Traditional herbal blends and botanical capsule formats formulated for mindful daily digestive routines.",
    sortOrder: 1,
  },
  {
    slug: "daily-wellness",
    name: "Daily Wellness",
    nameHi: "दैनिक स्वास्थ्य",
    description:
      "Balanced botanical essentials designed to complement calm, everyday Ayurvedic living.",
    sortOrder: 2,
  },
  {
    slug: "joint-mobility",
    name: "Joint & Mobility",
    nameHi: "जोड़ों की देखभाल",
    description:
      "Classical topical botanical oils and herbal formulations for active daily movement.",
    sortOrder: 3,
  },
  {
    slug: "personal-care",
    name: "Botanical Personal Care",
    nameHi: "व्यक्तिगत देखभाल",
    description:
      "Gentle plant-derived topical care inspired by time-honoured Ayurvedic traditions.",
    sortOrder: 4,
  },
  {
    slug: "womens-wellness",
    name: "Women's Wellness",
    nameHi: "महिला स्वास्थ्य",
    description:
      "Thoughtfully curated Ayurvedic daily botanicals crafted for women's routines.",
    sortOrder: 5,
  },
  // Subcategories
  {
    slug: "herbal-capsules",
    parentSlug: "digestive-care",
    name: "Herbal Capsules",
    nameHi: "हर्बल कैप्सूल",
    description: "Convenient botanical capsule formats for structured daily schedules.",
    sortOrder: 1,
  },
  {
    slug: "churnas-powders",
    parentSlug: "digestive-care",
    name: "Churnas & Powders",
    nameHi: "चूर्ण एवं पाउडर",
    description: "Finely milled traditional botanical powder preparations.",
    sortOrder: 2,
  },
  {
    slug: "classical-elixirs",
    parentSlug: "daily-wellness",
    name: "Classical Elixirs",
    nameHi: "आयुर्वेदिक टॉनिक",
    description: "Traditional liquid herbal infusions prepared in small batches.",
    sortOrder: 1,
  },
  {
    slug: "wellness-combos",
    parentSlug: "daily-wellness",
    name: "Value Combos",
    nameHi: "वैल्यू कॉम्बो पैक",
    description: "Curated multi-pack combinations offering convenient routine value.",
    sortOrder: 2,
  },
  {
    slug: "topical-oils",
    parentSlug: "joint-mobility",
    name: "Topical Botanical Oils",
    nameHi: "हर्बल मालिश तेल",
    description: "Slow-infused massage oils crafted for comforting topical routines.",
    sortOrder: 1,
  },
];

// IMPORTANT COMPLIANCE RULE:
// - Zero invented medical claims, licences, manufacturer details, benefits, or dosage instructions.
// - Synthetic test items are strictly flagged with isSyntheticDemo = true and labeled as Sample Catalogue entries.
const SEED_PRODUCTS: SeedProductInput[] = [
  // 1. Audited SASA product entry (only verified public title & audited INR 999 / 799 price;
  //    all packaging/licence/ingredient/usage fields intentionally left null until client sign-off).
  {
    slug: "sasa-pil-preventer",
    categorySlug: "herbal-capsules",
    title: "SASA Ayurved Pil Preventer",
    titleHi: "सासा आयुर्वेद पाइल प्रिवेंटर",
    shortDescription:
      "Ayurvedic botanical formulation from SASA Ayurveda. Detailed packaging composition and licence details will be published upon final verification.",
    description:
      "SASA Ayurved Pil Preventer is an Ayurvedic formulation in the SASA Ayurveda digestive care line. Verified ingredient list, usage directions, precautions, licence number, and manufacturer details will be updated directly from approved product packaging.",
    disclaimer: STANDARD_DISCLAIMER,
    attributesJson: {
      Format: "Ayurvedic Formulation",
      Category: "Digestive Care",
    },
    badges: ["FEATURED"],
    isFeatured: true,
    isSyntheticDemo: false,
    status: "PUBLISHED",
    images: [
      {
        url: "/images/catalogue/amber-apothecary-bottle.svg",
        altText: "SASA Ayurved Pil Preventer apothecary bottle illustration",
        isPrimary: true,
        sortOrder: 0,
      },
      {
        url: "/images/catalogue/value-combo-duo.svg",
        altText: "SASA Ayurved Pil Preventer multi-pack studio presentation",
        isPrimary: false,
        sortOrder: 1,
      },
    ],
    variants: [
      {
        sku: "SASA-PP-STD-01",
        packLabel: "Standard Pack",
        packLabelHi: "स्टैंडर्ड पैक",
        isCombo: false,
        mrpPaise: 99900,
        pricePaise: 79900,
        stockOnHand: 25,
        weightGrams: 120,
        sortOrder: 0,
      },
    ],
  },

  // 2–12. Synthetic Catalogue Fixtures (isSyntheticDemo = true) for testing categories,
  // subcategories, variants, combo packs, pricing sort, pagination, low stock & out-of-stock states.
  {
    slug: "sample-triphala-churna-blend",
    categorySlug: "churnas-powders",
    title: "Sample Triphala Botanical Blend",
    titleHi: "सैंपल त्रिफला चूर्ण",
    shortDescription:
      "Sample catalogue entry demonstrating multi-size herbal powder variants and value combo packs.",
    description:
      "Demonstration botanical powder entry configured to verify variant pricing, stock tracking, combo selection, and subcategory filtering.",
    disclaimer: STANDARD_DISCLAIMER,
    attributesJson: {
      Format: "Herbal Powder",
      ListingType: "Sample Catalogue Item",
    },
    badges: ["FEATURED", "COMBO"],
    isFeatured: true,
    isSyntheticDemo: true,
    status: "PUBLISHED",
    images: [
      {
        url: "/images/catalogue/emerald-herbal-jar.svg",
        altText: "Sample Triphala Botanical Blend herbal jar",
        isPrimary: true,
        sortOrder: 0,
      },
      {
        url: "/images/catalogue/value-combo-duo.svg",
        altText: "Sample Triphala Botanical Blend twin combo pack",
        isPrimary: false,
        sortOrder: 1,
      },
    ],
    variants: [
      {
        sku: "DEMO-TRIP-100G",
        packLabel: "100g Glass Jar",
        packLabelHi: "100 ग्राम जार",
        isCombo: false,
        mrpPaise: 44900,
        pricePaise: 34900,
        stockOnHand: 18,
        weightGrams: 100,
        sortOrder: 0,
      },
      {
        sku: "DEMO-TRIP-250G",
        packLabel: "250g Family Jar",
        packLabelHi: "250 ग्राम जार",
        isCombo: false,
        mrpPaise: 89900,
        pricePaise: 72900,
        stockOnHand: 9,
        weightGrams: 250,
        sortOrder: 1,
      },
      {
        sku: "DEMO-TRIP-COMBO2",
        packLabel: "Value Combo — Pack of 2 (200g)",
        packLabelHi: "वैल्यू कॉम्बो (2 पैक)",
        isCombo: true,
        mrpPaise: 89800,
        pricePaise: 64900,
        stockOnHand: 6,
        weightGrams: 200,
        sortOrder: 2,
      },
    ],
  },
  {
    slug: "sample-ashwagandha-root-capsules",
    categorySlug: "daily-wellness",
    title: "Sample Ashwagandha Root Capsules",
    titleHi: "सैंपल अश्वगंधा कैप्सूल",
    shortDescription:
      "Sample catalogue entry demonstrating in-stock and out-of-stock pack variants side by side.",
    description:
      "Demonstration daily wellness capsule listing featuring independent SKU inventory across single bottle, twin combo, and an out-of-stock refill pack.",
    disclaimer: STANDARD_DISCLAIMER,
    attributesJson: {
      Format: "Vegetarian Capsules",
      ListingType: "Sample Catalogue Item",
    },
    badges: ["FEATURED", "NEW"],
    isFeatured: true,
    isSyntheticDemo: true,
    status: "PUBLISHED",
    images: [
      {
        url: "/images/catalogue/amber-apothecary-bottle.svg",
        altText: "Sample Ashwagandha Root Capsules bottle",
        isPrimary: true,
        sortOrder: 0,
      },
      {
        url: "/images/catalogue/value-combo-duo.svg",
        altText: "Sample Ashwagandha Root Capsules twin combo",
        isPrimary: false,
        sortOrder: 1,
      },
    ],
    variants: [
      {
        sku: "DEMO-ASHW-60C",
        packLabel: "60 Capsules Bottle",
        isCombo: false,
        mrpPaise: 69900,
        pricePaise: 54900,
        stockOnHand: 14,
        weightGrams: 90,
        sortOrder: 0,
      },
      {
        sku: "DEMO-ASHW-120C",
        packLabel: "120 Capsules Bottle",
        isCombo: false,
        mrpPaise: 129900,
        pricePaise: 99900,
        stockOnHand: 0, // Explicitly tests unavailable variant selection!
        weightGrams: 165,
        sortOrder: 1,
      },
      {
        sku: "DEMO-ASHW-DUO",
        packLabel: "Twin Routine Combo (2 x 60 Caps)",
        isCombo: true,
        mrpPaise: 139800,
        pricePaise: 98900,
        stockOnHand: 4, // Low stock!
        weightGrams: 180,
        sortOrder: 2,
      },
    ],
  },
  {
    slug: "sample-brahmi-botanical-elixir",
    categorySlug: "classical-elixirs",
    title: "Sample Brahmi Botanical Elixir",
    titleHi: "सैंपल ब्राह्मी टॉनिक",
    shortDescription:
      "Sample classical liquid botanical elixir configured for category and price sorting verification.",
    description:
      "Demonstration liquid formulation listing illustrating classical tonic vessel visuals and multi-volume variant selection.",
    disclaimer: STANDARD_DISCLAIMER,
    attributesJson: {
      Format: "Liquid Botanical Tonic",
      ListingType: "Sample Catalogue Item",
    },
    badges: ["FEATURED"],
    isFeatured: true,
    isSyntheticDemo: true,
    status: "PUBLISHED",
    images: [
      {
        url: "/images/catalogue/golden-elixir-bottle.svg",
        altText: "Sample Brahmi Botanical Elixir dark glass bottle",
        isPrimary: true,
        sortOrder: 0,
      },
    ],
    variants: [
      {
        sku: "DEMO-BRAH-250ML",
        packLabel: "250ml Glass Bottle",
        isCombo: false,
        mrpPaise: 59900,
        pricePaise: 49900,
        stockOnHand: 22,
        weightGrams: 350,
        sortOrder: 0,
      },
      {
        sku: "DEMO-BRAH-500ML",
        packLabel: "500ml Apothecary Bottle",
        isCombo: false,
        mrpPaise: 109900,
        pricePaise: 89900,
        stockOnHand: 11,
        weightGrams: 680,
        sortOrder: 1,
      },
    ],
  },
  {
    slug: "sample-botanical-massage-oil",
    categorySlug: "topical-oils",
    title: "Sample Infused Botanical Massage Oil",
    titleHi: "सैंपल हर्बल मालिश तेल",
    shortDescription:
      "Sample topical massage oil in the Joint & Mobility category with flacon and combo formats.",
    description:
      "Demonstration topical botanical oil entry for testing category hierarchy navigation, price range filters, and variant switching.",
    disclaimer: STANDARD_DISCLAIMER,
    attributesJson: {
      Format: "Topical Oil",
      ListingType: "Sample Catalogue Item",
    },
    badges: ["FEATURED", "COMBO"],
    isFeatured: true,
    isSyntheticDemo: true,
    status: "PUBLISHED",
    images: [
      {
        url: "/images/catalogue/botanical-oil-flacon.svg",
        altText: "Sample Infused Botanical Massage Oil glass flacon",
        isPrimary: true,
        sortOrder: 0,
      },
      {
        url: "/images/catalogue/value-combo-duo.svg",
        altText: "Sample Infused Botanical Massage Oil twin set",
        isPrimary: false,
        sortOrder: 1,
      },
    ],
    variants: [
      {
        sku: "DEMO-OIL-100ML",
        packLabel: "100ml Dropper Flacon",
        isCombo: false,
        mrpPaise: 64900,
        pricePaise: 52900,
        stockOnHand: 16,
        weightGrams: 180,
        sortOrder: 0,
      },
      {
        sku: "DEMO-OIL-DUO",
        packLabel: "Joint Care Oil Combo (2 x 100ml)",
        isCombo: true,
        mrpPaise: 129800,
        pricePaise: 94900,
        stockOnHand: 7,
        weightGrams: 360,
        sortOrder: 1,
      },
    ],
  },
  {
    slug: "sample-digestive-routine-combo",
    categorySlug: "wellness-combos",
    title: "Sample Morning & Evening Wellness Combo",
    titleHi: "सैंपल दैनिक कॉम्बो पैक",
    shortDescription:
      "Sample value combo pack combining two botanical vessels with transparent savings display.",
    description:
      "Demonstration combo pack product configured to verify combo badges, coupon eligibility thresholds, and cart summary discounts.",
    disclaimer: STANDARD_DISCLAIMER,
    attributesJson: {
      Format: "Twin Combo Set",
      ListingType: "Sample Catalogue Item",
    },
    badges: ["FEATURED", "COMBO"],
    isFeatured: true,
    isSyntheticDemo: true,
    status: "PUBLISHED",
    images: [
      {
        url: "/images/catalogue/value-combo-duo.svg",
        altText: "Sample Morning and Evening Wellness Combo twin bottles",
        isPrimary: true,
        sortOrder: 0,
      },
      {
        url: "/images/catalogue/amber-apothecary-bottle.svg",
        altText: "Individual botanical vessel inside combo set",
        isPrimary: false,
        sortOrder: 1,
      },
    ],
    variants: [
      {
        sku: "DEMO-COMBO-DUO-01",
        packLabel: "Complete Twin Pack Combo",
        isCombo: true,
        mrpPaise: 199900,
        pricePaise: 149900,
        stockOnHand: 12,
        weightGrams: 400,
        sortOrder: 0,
      },
    ],
  },
  {
    slug: "sample-neem-tulsi-botanical-balm",
    categorySlug: "personal-care",
    title: "Sample Neem & Vetiver Botanical Balm",
    titleHi: "सैंपल नीम और खस बाम",
    shortDescription:
      "Sample gentle plant-derived topical balm showcasing Personal Care category filtering.",
    description:
      "Demonstration botanical balm listing configured for category navigation, search matching, and responsive product grid rendering.",
    disclaimer: STANDARD_DISCLAIMER,
    attributesJson: {
      Format: "Botanical Balm",
      ListingType: "Sample Catalogue Item",
    },
    badges: ["NEW"],
    isFeatured: false,
    isSyntheticDemo: true,
    status: "PUBLISHED",
    images: [
      {
        url: "/images/catalogue/botanical-balm-tin.svg",
        altText: "Sample Neem and Vetiver Botanical Balm jar",
        isPrimary: true,
        sortOrder: 0,
      },
    ],
    variants: [
      {
        sku: "DEMO-BALM-50G",
        packLabel: "50g Matte Jar",
        isCombo: false,
        mrpPaise: 49900,
        pricePaise: 39900,
        stockOnHand: 20,
        weightGrams: 95,
        sortOrder: 0,
      },
    ],
  },
  {
    slug: "sample-shatavari-balance-capsules",
    categorySlug: "womens-wellness",
    title: "Sample Shatavari Botanical Capsules",
    titleHi: "सैंपल शतावरी कैप्सूल",
    shortDescription:
      "Sample formulation in Women's Wellness category with single bottle and twin value pack.",
    description:
      "Demonstration Women's Wellness catalogue item built to verify category filtering, wishlist save, and move-to-cart workflows.",
    disclaimer: STANDARD_DISCLAIMER,
    attributesJson: {
      Format: "Vegetarian Capsules",
      ListingType: "Sample Catalogue Item",
    },
    badges: ["FEATURED"],
    isFeatured: false,
    isSyntheticDemo: true,
    status: "PUBLISHED",
    images: [
      {
        url: "/images/catalogue/amber-apothecary-bottle.svg",
        altText: "Sample Shatavari Botanical Capsules bottle",
        isPrimary: true,
        sortOrder: 0,
      },
    ],
    variants: [
      {
        sku: "DEMO-SHAT-60C",
        packLabel: "60 Capsules Bottle",
        isCombo: false,
        mrpPaise: 74900,
        pricePaise: 62900,
        stockOnHand: 15,
        weightGrams: 90,
        sortOrder: 0,
      },
      {
        sku: "DEMO-SHAT-COMBO",
        packLabel: "2-Month Value Combo",
        isCombo: true,
        mrpPaise: 149800,
        pricePaise: 114900,
        stockOnHand: 8,
        weightGrams: 180,
        sortOrder: 1,
      },
    ],
  },
  {
    slug: "sample-turmeric-golden-blend",
    categorySlug: "churnas-powders",
    title: "Sample Haldi & Spice Botanical Mix",
    titleHi: "सैंपल हल्दी हर्बल मिक्स",
    shortDescription:
      "Sample golden botanical kitchen blend testing lower price-tier sorting and search.",
    description:
      "Demonstration botanical powder entry used to validate ascending/descending price sorting and multi-page pagination.",
    disclaimer: STANDARD_DISCLAIMER,
    attributesJson: {
      Format: "Spiced Herbal Blend",
      ListingType: "Sample Catalogue Item",
    },
    badges: [],
    isFeatured: false,
    isSyntheticDemo: true,
    status: "PUBLISHED",
    images: [
      {
        url: "/images/catalogue/emerald-herbal-jar.svg",
        altText: "Sample Haldi and Spice Botanical Mix jar",
        isPrimary: true,
        sortOrder: 0,
      },
    ],
    variants: [
      {
        sku: "DEMO-HALD-100G",
        packLabel: "100g Tin Jar",
        isCombo: false,
        mrpPaise: 39900,
        pricePaise: 34900,
        stockOnHand: 30,
        weightGrams: 100,
        sortOrder: 0,
      },
    ],
  },
  {
    slug: "sample-amla-herbal-elixir",
    categorySlug: "classical-elixirs",
    title: "Sample Amla Classical Tonic",
    titleHi: "सैंपल आंवला टॉनिक",
    shortDescription:
      "Sample botanical elixir testing pagination beyond page 1 and high-value sorting.",
    description:
      "Demonstration liquid formulation configured to ensure catalog pagination displays clean multi-page controls.",
    disclaimer: STANDARD_DISCLAIMER,
    attributesJson: {
      Format: "Liquid Tonic",
      ListingType: "Sample Catalogue Item",
    },
    badges: ["NEW"],
    isFeatured: false,
    isSyntheticDemo: true,
    status: "PUBLISHED",
    images: [
      {
        url: "/images/catalogue/golden-elixir-bottle.svg",
        altText: "Sample Amla Classical Tonic bottle",
        isPrimary: true,
        sortOrder: 0,
      },
    ],
    variants: [
      {
        sku: "DEMO-AMLA-500ML",
        packLabel: "500ml Bottle",
        isCombo: false,
        mrpPaise: 84900,
        pricePaise: 69900,
        stockOnHand: 19,
        weightGrams: 640,
        sortOrder: 0,
      },
    ],
  },
  {
    slug: "sample-vetiver-skin-elixir",
    categorySlug: "personal-care",
    title: "Sample Vetiver & Rose Botanical Oil",
    titleHi: "सैंपल खस गुलाब तेल",
    shortDescription:
      "Sample aromatic botanical oil representing higher price-band items in catalogue sorting.",
    description:
      "Demonstration personal care botanical oil item verifying price-descending sorting and detail gallery layout.",
    disclaimer: STANDARD_DISCLAIMER,
    attributesJson: {
      Format: "Aromatic Oil",
      ListingType: "Sample Catalogue Item",
    },
    badges: [],
    isFeatured: false,
    isSyntheticDemo: true,
    status: "PUBLISHED",
    images: [
      {
        url: "/images/catalogue/botanical-oil-flacon.svg",
        altText: "Sample Vetiver and Rose Botanical Oil flacon",
        isPrimary: true,
        sortOrder: 0,
      },
    ],
    variants: [
      {
        sku: "DEMO-VETV-100ML",
        packLabel: "100ml Glass Flacon",
        isCombo: false,
        mrpPaise: 189900,
        pricePaise: 169900,
        stockOnHand: 5,
        weightGrams: 190,
        sortOrder: 0,
      },
    ],
  },
  {
    // Fully OUT-OF-STOCK published product (verifies OOS badge, disabled Add to Cart & inStock filter!)
    slug: "sample-seasonal-reserve-blend",
    categorySlug: "daily-wellness",
    title: "Sample Seasonal Reserve Blend",
    titleHi: "सैंपल मौसमी हर्बल ब्लेंड",
    shortDescription:
      "Sample out-of-stock formulation verifying unavailable product cards, filters, and Add to Cart protection.",
    description:
      "Demonstration product intentionally set to zero stock to verify out-of-stock badges, in-stock filter exclusion, and server-side cart rejection.",
    disclaimer: STANDARD_DISCLAIMER,
    attributesJson: {
      Format: "Seasonal Herbal Blend",
      ListingType: "Sample Catalogue Item",
    },
    badges: [],
    isFeatured: false,
    isSyntheticDemo: true,
    status: "PUBLISHED",
    images: [
      {
        url: "/images/catalogue/botanical-balm-tin.svg",
        altText: "Sample Seasonal Reserve Blend jar",
        isPrimary: true,
        sortOrder: 0,
      },
    ],
    variants: [
      {
        sku: "DEMO-SEAS-OOS-01",
        packLabel: "100g Limited Jar",
        isCombo: false,
        mrpPaise: 79900,
        pricePaise: 64900,
        stockOnHand: 0,
        weightGrams: 100,
        sortOrder: 0,
      },
    ],
  },

  // 13 & 14. Unpublished DRAFT & ARCHIVED products (MUST NEVER appear publicly or resolve via direct URL!)
  {
    slug: "sample-unpublished-draft-item",
    categorySlug: "daily-wellness",
    title: "Sample Unpublished Draft Formulation",
    shortDescription: "Internal unpublished draft fixture — must never render on public routes.",
    description: "Draft fixture used by automated security and catalogue visibility tests.",
    badges: [],
    isFeatured: true,
    isSyntheticDemo: true,
    status: "DRAFT",
    images: [
      {
        url: "/images/catalogue/amber-apothecary-bottle.svg",
        altText: "Draft fixture",
        isPrimary: true,
        sortOrder: 0,
      },
    ],
    variants: [
      {
        sku: "DEMO-DRAFT-001",
        packLabel: "Draft Pack",
        mrpPaise: 50000,
        pricePaise: 45000,
        stockOnHand: 10,
        sortOrder: 0,
      },
    ],
  },
  {
    slug: "sample-archived-legacy-item",
    categorySlug: "daily-wellness",
    title: "Sample Archived Legacy Formulation",
    shortDescription: "Archived fixture — must never render on public routes or be purchasable.",
    description: "Archived fixture used by automated visibility and cart protection tests.",
    badges: [],
    isFeatured: true,
    isSyntheticDemo: true,
    status: "ARCHIVED",
    images: [
      {
        url: "/images/catalogue/emerald-herbal-jar.svg",
        altText: "Archived fixture",
        isPrimary: true,
        sortOrder: 0,
      },
    ],
    variants: [
      {
        sku: "DEMO-ARCH-001",
        packLabel: "Archived Pack",
        mrpPaise: 50000,
        pricePaise: 45000,
        stockOnHand: 10,
        sortOrder: 0,
      },
    ],
  },
];

export const SEED_COUPON_CODES = [
  "WELCOME10",
  "HERBAL150",
  "EXPIRED20",
  "INACTIVE10",
  "MAXEDOUT",
] as const;

export async function seedDevCatalogue(prisma: PrismaClient): Promise<{
  categoriesCount: number;
  productsCount: number;
  publishedProductsCount: number;
  couponsCount: number;
}> {
  // 1. Ensure singleton StoreSetting row exists
  await prisma.storeSetting.upsert({
    where: { id: 1 },
    update: {},
    create: {
      id: 1,
      storeName: "SASA Ayurveda",
    },
  });

  // 2. Upsert top-level categories first, then subcategories
  const categoryIdBySlug = new Map<string, string>();
  const topLevel = SEED_CATEGORIES.filter((c) => !c.parentSlug);
  const subCategories = SEED_CATEGORIES.filter((c) => c.parentSlug);

  for (const cat of topLevel) {
    const row = await prisma.category.upsert({
      where: { slug: cat.slug },
      update: {
        name: cat.name,
        nameHi: cat.nameHi ?? null,
        description: cat.description,
        sortOrder: cat.sortOrder,
        isActive: true,
        parentId: null,
      },
      create: {
        slug: cat.slug,
        name: cat.name,
        nameHi: cat.nameHi ?? null,
        description: cat.description,
        sortOrder: cat.sortOrder,
        isActive: true,
      },
    });
    categoryIdBySlug.set(cat.slug, row.id);
  }

  for (const cat of subCategories) {
    const parentId = cat.parentSlug ? categoryIdBySlug.get(cat.parentSlug) ?? null : null;
    const row = await prisma.category.upsert({
      where: { slug: cat.slug },
      update: {
        name: cat.name,
        nameHi: cat.nameHi ?? null,
        description: cat.description,
        sortOrder: cat.sortOrder,
        isActive: true,
        parentId,
      },
      create: {
        slug: cat.slug,
        parentId,
        name: cat.name,
        nameHi: cat.nameHi ?? null,
        description: cat.description,
        sortOrder: cat.sortOrder,
        isActive: true,
      },
    });
    categoryIdBySlug.set(cat.slug, row.id);
  }

  // 3. Upsert products, images, and variants idempotently
  for (const item of SEED_PRODUCTS) {
    const categoryId = categoryIdBySlug.get(item.categorySlug);
    if (!categoryId) {
      throw new Error(`Missing seeded category slug: ${item.categorySlug}`);
    }

    const product = await prisma.product.upsert({
      where: { slug: item.slug },
      update: {
        categoryId,
        title: item.title,
        titleHi: item.titleHi ?? null,
        shortDescription: item.shortDescription,
        description: item.description,
        descriptionHi: item.descriptionHi ?? null,
        disclaimer: item.disclaimer ?? null,
        attributesJson: item.attributesJson ?? undefined,
        badges: item.badges,
        isFeatured: item.isFeatured,
        isSyntheticDemo: item.isSyntheticDemo,
        status: item.status,
        deletedAt: null,
      },
      create: {
        slug: item.slug,
        categoryId,
        title: item.title,
        titleHi: item.titleHi ?? null,
        shortDescription: item.shortDescription,
        description: item.description,
        descriptionHi: item.descriptionHi ?? null,
        disclaimer: item.disclaimer ?? null,
        attributesJson: item.attributesJson ?? undefined,
        badges: item.badges,
        isFeatured: item.isFeatured,
        isSyntheticDemo: item.isSyntheticDemo,
        status: item.status,
      },
    });

    // Replace product images cleanly on re-seed
    await prisma.productImage.deleteMany({ where: { productId: product.id } });
    if (item.images.length > 0) {
      await prisma.productImage.createMany({
        data: item.images.map((img) => ({
          productId: product.id,
          url: img.url,
          altText: img.altText,
          width: 800,
          height: 800,
          isPrimary: img.isPrimary,
          sortOrder: img.sortOrder,
        })),
      });
    }

    // Upsert variants by SKU
    for (const v of item.variants) {
      await prisma.productVariant.upsert({
        where: { sku: v.sku },
        update: {
          productId: product.id,
          packLabel: v.packLabel,
          packLabelHi: v.packLabelHi ?? null,
          isCombo: v.isCombo ?? false,
          mrpPaise: v.mrpPaise,
          pricePaise: v.pricePaise,
          stockOnHand: v.stockOnHand,
          stockReserved: 0,
          weightGrams: v.weightGrams ?? null,
          isActive: v.isActive ?? true,
          sortOrder: v.sortOrder,
          deletedAt: null,
        },
        create: {
          productId: product.id,
          sku: v.sku,
          packLabel: v.packLabel,
          packLabelHi: v.packLabelHi ?? null,
          isCombo: v.isCombo ?? false,
          mrpPaise: v.mrpPaise,
          pricePaise: v.pricePaise,
          stockOnHand: v.stockOnHand,
          stockReserved: 0,
          weightGrams: v.weightGrams ?? null,
          isActive: v.isActive ?? true,
          sortOrder: v.sortOrder,
        },
      });
    }
  }

  // 4. Upsert sample coupons for cart validation testing
  const now = new Date();
  const oneYearLater = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000);
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);

  const coupons = [
    {
      code: "WELCOME10",
      description: "10% off on orders of ₹500 or more (up to ₹300 savings)",
      discountType: "PERCENTAGE" as const,
      discountValue: 1000, // 10.00%
      maxDiscountPaise: 30000,
      minOrderPaise: 50000,
      maxUses: 500,
      usedCount: 0,
      startsAt: thirtyDaysAgo,
      expiresAt: oneYearLater,
      isActive: true,
    },
    {
      code: "HERBAL150",
      description: "Flat ₹150 off on orders of ₹1,000 or more",
      discountType: "FIXED" as const,
      discountValue: 15000,
      maxDiscountPaise: null,
      minOrderPaise: 100000,
      maxUses: 200,
      usedCount: 0,
      startsAt: thirtyDaysAgo,
      expiresAt: oneYearLater,
      isActive: true,
    },
    {
      code: "EXPIRED20",
      description: "Sample expired coupon for validation testing",
      discountType: "PERCENTAGE" as const,
      discountValue: 2000,
      maxDiscountPaise: 50000,
      minOrderPaise: 0,
      maxUses: 100,
      usedCount: 0,
      startsAt: thirtyDaysAgo,
      expiresAt: oneDayAgo,
      isActive: true,
    },
    {
      code: "INACTIVE10",
      description: "Sample disabled coupon for validation testing",
      discountType: "PERCENTAGE" as const,
      discountValue: 1000,
      maxDiscountPaise: null,
      minOrderPaise: 0,
      maxUses: 100,
      usedCount: 0,
      startsAt: thirtyDaysAgo,
      expiresAt: oneYearLater,
      isActive: false,
    },
    {
      code: "MAXEDOUT",
      description: "Sample exhausted coupon for usage-limit testing",
      discountType: "FIXED" as const,
      discountValue: 10000,
      maxDiscountPaise: null,
      minOrderPaise: 0,
      maxUses: 1,
      usedCount: 1,
      startsAt: thirtyDaysAgo,
      expiresAt: oneYearLater,
      isActive: true,
    },
  ];

  for (const coupon of coupons) {
    await prisma.coupon.upsert({
      where: { code: coupon.code },
      update: coupon,
      create: coupon,
    });
  }

  return {
    categoriesCount: SEED_CATEGORIES.length,
    productsCount: SEED_PRODUCTS.length,
    publishedProductsCount: SEED_PRODUCTS.filter((p) => p.status === "PUBLISHED").length,
    couponsCount: coupons.length,
  };
}

/**
 * Safely removes all synthetic demonstration products (isSyntheticDemo = true)
 * and sample test coupons prior to client delivery while preserving real verified products.
 */
export async function clearSyntheticDemoData(prisma: PrismaClient): Promise<{
  removedProducts: number;
  removedCoupons: number;
}> {
  const demoProducts = await prisma.product.findMany({
    where: { isSyntheticDemo: true },
    select: { id: true },
  });
  const demoProductIds = demoProducts.map((p) => p.id);

  if (demoProductIds.length > 0) {
    await prisma.cartItem.deleteMany({
      where: { variant: { productId: { in: demoProductIds } } },
    });
    await prisma.wishlist.deleteMany({
      where: { productId: { in: demoProductIds } },
    });
    await prisma.productVariant.deleteMany({
      where: { productId: { in: demoProductIds } },
    });
    await prisma.productImage.deleteMany({
      where: { productId: { in: demoProductIds } },
    });
    await prisma.product.deleteMany({
      where: { id: { in: demoProductIds } },
    });
  }

  const deletedCoupons = await prisma.coupon.deleteMany({
    where: { code: { in: [...SEED_COUPON_CODES] } },
  });

  return {
    removedProducts: demoProductIds.length,
    removedCoupons: deletedCoupons.count,
  };
}
