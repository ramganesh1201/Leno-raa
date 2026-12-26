import type { Product } from "@/lib/catalog";

/**
 * Grounded catalog definitions for the newly introduced active products.
 * - Rose Petals Soap uses src/assets/soaps/Rose petals soap.jpeg (price editable via Admin).
 * - Suvarna Glow Oil uses src/assets/soaps/Suvarna glow oil.jpeg, 15 ml, ₹380.
 * - Goat Milk Soap uses src/assets/soaps/Goat milk soap.jpeg (merges with live DB row for real price/stock).
 * - Live Supabase rows override these entries automatically when present.
 */
export const NEW_CATALOG_PRODUCTS: Product[] = [
  {
    id: "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
    slug: "rose-petals-soap",
    name: "Rose Butterfly Blush",
    category: "Handmade Herbal Cold Process Soap",
    collection: "calm",
    collections: ["calm", "relax"],
    price: 140,
    weight: "90g",
    packaging: "Hand-wrapped protective kraft packaging",
    stock: 100,
    status: "active",
    featured: true,
    tagline: "Pink layered handmade soap with rose petals",
    description:
      "A pink layered handmade herbal cold process soap crafted with rose petals, sangu poo, carrot, nourishing plant oils, shea butter, and essential oils.",
    skinType: "General daily use",
    ingredients: [
      "Rose Petals",
      "Sangu Poo",
      "Carrot",
      "Coconut Oil",
      "Rice Bran Oil",
      "Palm Oil",
      "Almond Oil",
      "Shea Butter",
      "Lavender Oil",
      "Cedarwood Oil",
      "Sodium Hydroxide",
      "Water",
    ],
    benefits: [
      "Pink layered handmade cold-process bar",
      "Contains botanical extracts, plant oils, and shea butter",
      "Lightly scented with lavender and cedarwood essential oils",
    ],
    features: [
      "Handmade herbal cold process soap",
      "Pink layered appearance with visible rose petals",
      "Small-batch artisanal crafting by Leno-Raa",
    ],
    howToUse: [
      "Wet skin and work the bar gently between your palms to create a soft lather.",
      "Apply evenly over skin with gentle circular motions.",
      "Rinse thoroughly with clean water and pat dry.",
      "Store the bar on a well-draining soap dish between uses to preserve it.",
    ],
    notes: "Floral rose notes balanced with soft lavender and warm cedarwood.",
    ambience: "petals",
    accentColor: "#b86f7c",
    bgTint: "rgba(184, 111, 124, 0.05)",
    image: "/src/assets/soaps/Rose petals soap.jpeg",
    images: ["/src/assets/soaps/Rose petals soap.jpeg"],
    needsAdminSetup: false,
  },
  {
    id: "1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed",
    slug: "suvarna-glow-oil",
    name: "Suvarna Glow Oil",
    category: "Herbal Skincare Oil",
    collection: "oils",
    collections: ["oils", "herbal"],
    price: 380,
    weight: "15 ml",
    packaging: "Amber glass dropper bottle",
    stock: 100,
    status: "active",
    featured: true,
    tagline: "Traditional herbal Ayurvedic skincare oil in amber glass",
    description:
      "A separate herbal Ayurvedic skincare oil presented in an amber glass dropper bottle, formulated with traditional botanical ingredients including sesame oil, coconut oil, lodhra, usira, liquorice, triphala, manjistha, dadima, draksha, and milk.",
    skinType: "Herbal Skincare Oil",
    ingredients: [
      "Sesame Oil",
      "Coconut Oil",
      "Lodhra",
      "Usira",
      "Liquorice",
      "Haritaki",
      "Vibhitaki",
      "Amalaki",
      "Manjistha",
      "Dadima",
      "Draksha",
      "Cow Milk",
      "Buffalo Milk",
    ],
    benefits: [
      "Herbal Skincare Oil — separate from soap range",
      "Housed in an amber glass dropper bottle for convenient dispensing",
      "Crafted with 13 traditional botanical and oil ingredients",
    ],
    features: [
      "Herbal Skincare Oil category",
      "Amber glass dropper bottle packaging",
      "15 ml net volume",
    ],
    howToUse: [
      "Use the glass dropper to dispense a few drops onto clean, dry palms.",
      "Warm lightly between hands and gently massage onto the desired area.",
      "Perform a small patch test before regular use, especially on sensitive skin.",
      "Close the dropper tightly and store away from direct sunlight.",
    ],
    notes: "Warm, earthy, traditional herbal oil aroma.",
    ambience: "goldDust",
    accentColor: "#9a7438",
    bgTint: "rgba(154, 116, 56, 0.06)",
    image: "/src/assets/soaps/Suvarna glow oil.jpeg",
    images: ["/src/assets/soaps/Suvarna glow oil.jpeg"],
    needsAdminSetup: false,
  },
  {
    id: "d4edf043-98aa-4364-ab8d-a2a174f073ca",
    slug: "goat-milk",
    name: "Kuppi Amrut",
    category: "Handmade Soap",
    collection: "nourish",
    collections: ["nourish"],
    price: 140,
    weight: "90g",
    packaging: "Hand-wrapped protective packaging",
    stock: 100,
    status: "active",
    featured: true,
    tagline: "Handcrafted herbal soap with goat milk",
    description:
      "Kuppi Amrut — active Leno-Raa handmade soap. Product details and ingredients can be updated directly through the Admin dashboard.",
    skinType: "Dry Skin",
    ingredients: [],
    benefits: ["Active handmade soap in the Nourish & Hydrate collection"],
    features: [
      "Handmade soap by Leno-Raa",
      "Editable ingredient list and details via Admin product manager",
    ],
    howToUse: [
      "Wet skin and work the bar gently between palms to create a lather.",
      "Rinse thoroughly with clean water and store on a well-draining dish.",
    ],
    notes: "Warm, gentle cream aroma.",
    ambience: "cream",
    accentColor: "#c5a776",
    bgTint: "rgba(197, 167, 118, 0.05)",
    image: "/src/assets/soaps/Goat milk soap.jpeg",
    images: ["/src/assets/soaps/Goat milk soap.jpeg"],
    needsAdminSetup: false,
  },
];

export function getNewCatalogFallbackBySlug(slug: string): Product | undefined {
  const normalized = slug.toLowerCase().trim();
  return NEW_CATALOG_PRODUCTS.find((p) => p.slug.toLowerCase() === normalized);
}
