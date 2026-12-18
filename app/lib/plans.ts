export type ServiceCategoryId =
  | "brand-design"
  | "marketing-social"
  | "growth-audit";

export interface Plan {
  id: string;
  name: string;
  price: string;
  numericPrice: number;
  cycle: string;
  delivery: string;
  revisions: string;
  category: ServiceCategoryId;
  badge?: string;
  icon?: string;
  featured?: boolean;
  desc: string;
  features: string[];
}

export interface ServiceTabMeta {
  id: ServiceCategoryId;
  label: string;
  icon: string;
  note: string;
}

export const SERVICE_TABS: ServiceTabMeta[] = [
  {
    id: "brand-design",
    label: "Brand & Design",
    icon: "palette",
    note: "Custom brand visuals, logos, thumbnails, and full identity systems delivered with source files.",
  },
  {
    id: "marketing-social",
    label: "Marketing & Social",
    icon: "campaign",
    note: "Ready-to-launch social kits, editorial calendars, email templates, and high-converting ad creative.",
  },
  {
    id: "growth-audit",
    label: "Growth, Web & Audit",
    icon: "insights",
    note: "Actionable audits, SEO keyword roadmaps, landing pages, and competitor intelligence.",
  },
];

export const ALL_PLANS: Plan[] = [
  {
    id: "social-template-kit",
    name: "Social Media Template Kit",
    price: "$10.99",
    numericPrice: 10.99,
    cycle: "/project",
    delivery: "2 Days",
    revisions: "2 Rounds",
    category: "marketing-social",
    badge: "Starter",
    icon: "style",
    desc: "Cohesive, reusable social media post and story templates tailored to your brand.",
    features: [
      "10 editable post & story templates",
      "Consistent typography & color palette",
      "Formatted for Instagram, FB & LinkedIn",
      "Canva / Figma editable source link",
    ],
  },
  {
    id: "basic-logo-design",
    name: "Basic Logo Design",
    price: "$15.99",
    numericPrice: 15.99,
    cycle: "/project",
    delivery: "3 Days",
    revisions: "2 Rounds",
    category: "brand-design",
    badge: "Starter",
    icon: "palette",
    desc: "Clean, memorable primary logo mark crafted for startups and digital brands.",
    features: [
      "2 initial custom logo concepts",
      "High-resolution PNG & SVG exports",
      "Light & dark background variations",
      "Full commercial usage rights",
    ],
  },
  {
    id: "custom-thumbnail-pack",
    name: "Custom Thumbnail Pack",
    price: "$25.99",
    numericPrice: 25.99,
    cycle: "/project",
    delivery: "2 Days",
    revisions: "2 Rounds",
    category: "brand-design",
    badge: "Popular",
    icon: "photo_library",
    featured: true,
    desc: "High-CTR YouTube and short-form cover thumbnails engineered for clicks.",
    features: [
      "5 custom scroll-stopping thumbnails",
      "Bold subject cutouts & lighting polish",
      "1280x720 HD YouTube & Shorts ready",
      "Editable layered source files included",
    ],
  },
  {
    id: "content-calendar-planning",
    name: "Content Calendar Planning",
    price: "$30.99",
    numericPrice: 30.99,
    cycle: "/project",
    delivery: "2 Days",
    revisions: "2 Rounds",
    category: "marketing-social",
    badge: "New",
    icon: "calendar_month",
    featured: true,
    desc: "Structured 30-day editorial content plan aligned with engagement and campaign goals.",
    features: [
      "30-day cross-channel posting roadmap",
      "Post hooks, angles & format breakdown",
      "Optimal posting cadence & hashtag clusters",
      "Delivered in Notion / Google Sheets",
    ],
  },
  {
    id: "email-marketing-template",
    name: "Email Marketing Template",
    price: "$35.99",
    numericPrice: 35.99,
    cycle: "/project",
    delivery: "3 Days",
    revisions: "2 Rounds",
    category: "marketing-social",
    badge: "Standard",
    icon: "mail",
    desc: "Responsive branded email layout built for product launches, newsletters, and retention.",
    features: [
      "Custom mobile-responsive email design",
      "Header, product grid & CTA blocks",
      "Clean HTML export & Figma layout",
      "Compatible with Klaviyo & Mailchimp",
    ],
  },
  {
    id: "social-media-audit",
    name: "Social Media Audit",
    price: "$40.99",
    numericPrice: 40.99,
    cycle: "/project",
    delivery: "2 Days",
    revisions: "1 Round",
    category: "growth-audit",
    badge: "New",
    icon: "fact_check",
    desc: "Diagnostic review of your social channels with practical optimization priorities.",
    features: [
      "Profile, bio & visual positioning review",
      "Content performance & hook diagnostics",
      "Engagement & growth bottleneck report",
      "Actionable 30-day improvement checklist",
    ],
  },
  {
    id: "seo-keyword-research",
    name: "SEO Keyword Research",
    price: "$45.99",
    numericPrice: 45.99,
    cycle: "/project",
    delivery: "3 Days",
    revisions: "2 Rounds",
    category: "growth-audit",
    badge: "SEO",
    icon: "manage_search",
    desc: "Data-backed keyword opportunities mapped by buyer intent, difficulty, and search volume.",
    features: [
      "50+ targeted high-intent keywords",
      "Search volume & difficulty metrics",
      "Topic cluster & page mapping sheet",
      "Quick-win low-competition picks",
    ],
  },
  {
    id: "landing-page-design",
    name: "Landing Page Design",
    price: "$55.99",
    numericPrice: 55.99,
    cycle: "/project",
    delivery: "5 Days",
    revisions: "3 Rounds",
    category: "growth-audit",
    badge: "Most Popular",
    icon: "web",
    featured: true,
    desc: "Conversion-focused responsive landing page UI designed for clarity and lead capture.",
    features: [
      "Full desktop & mobile UI in Figma",
      "Persuasive hero, social proof & CTA flow",
      "Custom visual hierarchy & iconography",
      "Developer-ready component specs",
    ],
  },
  {
    id: "brand-style-guide",
    name: "Brand Style Guide",
    price: "$65.99",
    numericPrice: 65.99,
    cycle: "/project",
    delivery: "4 Days",
    revisions: "3 Rounds",
    category: "brand-design",
    badge: "Pro",
    icon: "auto_awesome",
    desc: "Clear visual rulebook defining logo usage, typography, color tokens, and imagery.",
    features: [
      "Primary & secondary color specs (HEX/RGB)",
      "Typography scale & pairing rules",
      "Logo spacing, sizing & misuse guidelines",
      "Polished print & web PDF brand book",
    ],
  },
  {
    id: "social-media-ad-creative",
    name: "Social Media Ad Creative",
    price: "$75.99",
    numericPrice: 75.99,
    cycle: "/project",
    delivery: "3 Days",
    revisions: "3 Rounds",
    category: "marketing-social",
    badge: "Performance",
    icon: "ads_click",
    desc: "Scroll-stopping paid ad creatives crafted for Meta, TikTok, and YouTube campaigns.",
    features: [
      "4 static/carousel high-converting ad sets",
      "Multiple aspect ratios (1:1, 4:5, 9:16)",
      "Conversion copy & CTA badge variations",
      "A/B testable hook headlines included",
    ],
  },
  {
    id: "full-brand-identity-package",
    name: "Full Brand Identity Package",
    price: "$85.99",
    numericPrice: 85.99,
    cycle: "/project",
    delivery: "7 Days",
    revisions: "Unlimited",
    category: "brand-design",
    badge: "Complete",
    icon: "workspace_premium",
    desc: "Complete visual identity system combining custom logo suite, brand book, and stationery.",
    features: [
      "3 distinct logo concepts + full variations",
      "Complete color, font & pattern system",
      "Comprehensive brand guidelines book",
      "All vector & print-ready source files",
    ],
  },
  {
    id: "competitor-analysis-report",
    name: "Competitor Analysis & Report",
    price: "$95.99",
    numericPrice: 95.99,
    cycle: "/project",
    delivery: "4 Days",
    revisions: "2 Rounds",
    category: "growth-audit",
    badge: "Enterprise",
    icon: "insights",
    desc: "Deep competitive market breakdown covering positioning, offers, funnels, and growth gaps.",
    features: [
      "Analysis of top 5 market competitors",
      "Pricing, messaging & offer teardown",
      "Organic & paid channel gap insights",
      "Executive strategy deck & action plan",
    ],
  },
];

export function getPlansByCategory(category: ServiceCategoryId): Plan[] {
  return ALL_PLANS.filter((plan) => plan.category === category);
}

/**
 * Finds the nearest package whose price is >= the given amount.
 * Falls back to the highest-priced package when amount exceeds all packages.
 */
export function findNearestLargerPlan(amount: number): Plan {
  const sorted = ALL_PLANS.slice().sort(
    (a, b) => a.numericPrice - b.numericPrice
  );
  if (!Number.isFinite(amount) || amount <= 0) {
    return sorted[0];
  }
  return (
    sorted.find((plan) => plan.numericPrice >= amount) ||
    sorted[sorted.length - 1]
  );
}

export function getPlanByNameOrId(
  query?: string | null,
  priceQuery?: string | null
): Plan {
  if (!query && !priceQuery) return ALL_PLANS[0];

  const q = (query || "").toLowerCase().trim();
  const pq = (priceQuery || "").toLowerCase().trim();

  // 1. Search by exact ID
  if (q) {
    const byId = ALL_PLANS.find((p) => p.id.toLowerCase() === q);
    if (byId) return byId;

    // 2. Search by exact name
    const byName = ALL_PLANS.find((p) => p.name.toLowerCase() === q);
    if (byName) return byName;

    // 3. Search by partial name or ID
    const byPartial = ALL_PLANS.find(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        q.includes(p.name.toLowerCase()) ||
        p.id.toLowerCase().includes(q)
    );
    if (byPartial) return byPartial;
  }

  // 4. Search by exact or nearest-larger numeric price
  const numericSource = pq || q;
  const numericMatch = numericSource.match(/[0-9]+(?:\.[0-9]+)?/);
  if (numericMatch) {
    const parsedPrice = Number(numericMatch[0]);
    if (Number.isFinite(parsedPrice) && parsedPrice > 0) {
      const exactPricePlan = ALL_PLANS.find(
        (p) => Math.abs(p.numericPrice - parsedPrice) < 0.005
      );
      if (exactPricePlan) return exactPricePlan;
      return findNearestLargerPlan(parsedPrice);
    }
  }

  return ALL_PLANS[0];
}
