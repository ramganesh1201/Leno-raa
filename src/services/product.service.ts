import { supabase } from "@/lib/supabase";
import { isRemovedProduct, type Product } from "@/lib/catalog";
import { NEW_CATALOG_PRODUCTS, getNewCatalogFallbackBySlug } from "@/lib/newCatalogProducts";

function mapRowToProduct(row: any): Product {
  const meta = (row.ui_metadata as any) || {};
  const collections = Array.isArray(meta.collections)
    ? [...new Set(meta.collections.filter(Boolean))]
    : meta.collection
      ? [meta.collection]
      : [];

  const slugLower = String(row.slug || "").toLowerCase().trim();
  const isGoatMilk = slugLower === "goat-milk" || row.id === "d4edf043-98aa-4364-ab8d-a2a174f073ca";
  const isRosePetals = slugLower === "rose-petals-soap";
  const isSuvarnaOil = slugLower === "suvarna-glow-oil";
  const isAloeGel = slugLower === "aloe-vera gel" || slugLower === "aloe-vera-gel" || row.id === "5175244d-6a5f-4e55-bc36-8d4f3f4e4ae2";

  let image = meta.image || (Array.isArray(row.images) ? row.images[0] : "") || "";
  let images: string[] =
    Array.isArray(meta.images) && meta.images.length > 0
      ? meta.images
      : Array.isArray(row.images)
        ? row.images
        : [];
  let name = row.name;
  let category = meta.category || "Handmade Herbal Cold Process Soap";
  let price = Number(row.price ?? 0);
  let weight = meta.weight || (meta.category === "Herbal Skincare Oil" ? "15 ml" : "90g");

  if (isGoatMilk) {
    name = "Kuppi Amrut";
    category = "Handmade Soap";
    price = 140;
    if (!image || image.includes("goatmilk.webp") || image.includes("goatmilk.jpeg")) {
      image = "/src/assets/soaps/Goat milk soap.jpeg";
      images = ["/src/assets/soaps/Goat milk soap.jpeg"];
    }
  } else if (isRosePetals) {
    name = "Rose Butterfly Blush";
    category = meta.category || "Handmade Herbal Cold Process Soap";
    price = 140;
    if (!image) {
      image = "/src/assets/soaps/Rose petals soap.jpeg";
      images = ["/src/assets/soaps/Rose petals soap.jpeg"];
    }
  } else if (isSuvarnaOil) {
    category = "Herbal Skincare Oil";
    weight = meta.weight || "15 ml";
    if (!price || price <= 0) price = 380;
    if (!image) {
      image = "/src/assets/soaps/Suvarna glow oil.jpeg";
      images = ["/src/assets/soaps/Suvarna glow oil.jpeg"];
    }
  } else if (isAloeGel) {
    weight = meta.weight && meta.weight.trim() ? meta.weight : "80 gm";
    category = meta.category || "Handmade Herbal Cold Process Soap";
  }

  return {
    id: row.id,
    slug: row.slug,
    name,
    category,
    description: row.description || "",
    price,
    weight,
    packaging: meta.packaging || (isSuvarnaOil ? "Amber glass dropper bottle" : ""),
    stock: typeof row.stock === "number" ? Math.max(0, row.stock) : 0,
    status: row.status || "active",
    featured: Boolean(row.featured) || isGoatMilk || isRosePetals || isSuvarnaOil,
    tagline: meta.tagline || "",
    skinType: meta.skinType || "",
    collection: meta.collection ?? collections[0] ?? null,
    collections,
    ingredients: Array.isArray(meta.ingredients) ? meta.ingredients : [],
    benefits: Array.isArray(meta.benefits) ? meta.benefits : [],
    features: Array.isArray(meta.features) ? meta.features : [],
    howToUse: Array.isArray(meta.howToUse) ? meta.howToUse : [],
    notes: meta.notes || "",
    ambience: meta.ambience || "mist",
    accentColor: meta.accentColor || "#000",
    bgTint: meta.bgTint || "transparent",
    image,
    images,
    needsAdminSetup: price <= 0,
  } as Product;
}

export const productService = {
  async getProducts(): Promise<Product[]> {
    const { data, error } = await supabase
      .from("products")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) throw error;

    const dbProducts = (data || [])
      .filter((row) => !isRemovedProduct(row))
      .map(mapRowToProduct);

    const existingSlugs = new Set(dbProducts.map((p) => p.slug.toLowerCase().trim()));
    const fallbackEntries = NEW_CATALOG_PRODUCTS.filter(
      (p) => !existingSlugs.has(p.slug.toLowerCase().trim()),
    );

    return [...fallbackEntries, ...dbProducts];
  },

  async getProductBySlug(slug: string): Promise<Product | undefined> {
    const decodedSlug = decodeURIComponent(slug);
    const { data, error } = await supabase
      .from("products")
      .select("*")
      .eq("slug", decodedSlug)
      .maybeSingle();

    if (!error && data && !isRemovedProduct(data)) {
      return mapRowToProduct(data);
    }

    const fallback = getNewCatalogFallbackBySlug(decodedSlug);
    if (fallback) return fallback;

    return undefined;
  },

  async getProductById(id: string): Promise<Product | undefined> {
    const fallback = NEW_CATALOG_PRODUCTS.find((p) => p.id === id);
    const { data, error } = await supabase.from("products").select("*").eq("id", id).maybeSingle();

    if (error || !data) return fallback;

    return mapRowToProduct(data);
  },
};
