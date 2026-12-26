import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { generateMetadata } from "@/lib/seo/metadata";
import { generateSchema } from "@/lib/seo/schema";
import { motion } from "framer-motion";
import { useEffect, useState, useMemo, memo } from "react";
import {
  getCollection,
  collections,
  type ThemeKey,
  getProductCollections,
  type Product,
} from "@/lib/catalog";
import { productService } from "@/services/product.service";
import { useTheme } from "@/lib/store";
import { supabase } from "@/lib/supabase";
import allSoaps from "@/assets/all-soaps.webp";
import { ProductCard } from "@/components/ProductCard";
import { SplitText } from "@/components/immersive/SplitText";
import { Reveal } from "@/components/immersive/Reveal";
import { MobileCollectionLayout } from "@/components/MobileCollectionLayout";
import { resolveImageUrl } from "@/lib/imageResolver";
import { Search, SlidersHorizontal, X } from "lucide-react";

export const Route = createFileRoute("/collections/$slug")({
  loader: async ({ params }) => {
    const allProducts = await productService.getProducts();
    let collection: any;
    let items: Product[];

    if (params.slug === "all") {
      collection = {
        slug: "all",
        id: "all-products",
        name: "Shop All",
        eyebrow: "Complete Collection",
        purpose: "Explore our handmade herbal soaps and Ayurvedic skincare oils",
        scene: "The Atelier",
        environment: "A calm, curated gallery of botanical skincare crafted in small batches.",
        benefits: ["Handmade in Small Batches", "Botanical Ingredients", "Soaps & Skincare Oils"],
        image: allSoaps,
        ambience: "mist",
      };
      items = allProducts;
    } else {
      collection = getCollection(params.slug);
      if (!collection) throw notFound();
      items = allProducts.filter((p) =>
        getProductCollections(p).includes(params.slug as ThemeKey),
      );
    }

    const { data: reviewsData } = await supabase
      .from("reviews")
      .select("product_id, rating")
      .eq("status", "approved");

    const ratingsMap: Record<string, { avg: number; count: number }> = {};
    if (reviewsData) {
      const agg: Record<string, { sum: number; count: number }> = {};
      reviewsData.forEach((r) => {
        if (!agg[r.product_id]) agg[r.product_id] = { sum: 0, count: 0 };
        agg[r.product_id].sum += r.rating;
        agg[r.product_id].count += 1;
      });
      Object.keys(agg).forEach((id) => {
        ratingsMap[id] = {
          avg: Number((agg[id].sum / agg[id].count).toFixed(1)),
          count: agg[id].count,
        };
      });
    }

    return { collection, items, allProducts, ratingsMap };
  },
  head: ({ loaderData }) => {
    if (!loaderData) return { meta: [{ title: "Not found — Leno-Raa" }] };
    const { collection } = loaderData;
    return {
      meta: generateMetadata({
        title: collection.name,
        description: `${collection.purpose}. ${collection.environment}`,
        path: `/collections/${collection.slug}`,
        type: "website",
      }),
      scripts: [
        {
          type: "application/ld+json",
          children: JSON.stringify(
            generateSchema.breadcrumb([
              { name: "Collections", url: "/collections/all" },
              { name: collection.name, url: `/collections/${collection.slug}` },
            ]),
          ),
        },
      ],
    };
  },
  component: CollectionPage,
  notFoundComponent: () => (
    <div className="pt-40 text-center">
      <h1 className="text-display text-4xl">Chapter not found</h1>
      <Link to="/" className="btn-lux mt-8">
        Return home
      </Link>
    </div>
  ),
});

function CollectionPage() {
  const { collection, items, ratingsMap } = Route.useLoaderData();
  const setTheme = useTheme((s) => s.setTheme);
  const otherChapters = collections.filter((c) => c.slug !== collection.slug);

  useEffect(() => {
    setTheme(
      collection.slug === "all" ? "default" : (collection.slug as ThemeKey),
      collection.ambience,
    );
  }, [collection.slug, collection.ambience, setTheme]);

  return (
    <div data-theme={collection.slug} className="relative">
      <div className="hidden md:block">
        <DesktopCollectionLayout
          collection={collection}
          items={items}
          otherChapters={otherChapters}
          ratingsMap={ratingsMap}
        />
      </div>
      <div className="block md:hidden">
        <MobileCollectionLayout
          collection={collection}
          items={items}
          otherChapters={otherChapters}
          ratingsMap={ratingsMap}
        />
      </div>
    </div>
  );
}

export interface CollectionData {
  slug: string;
  image: string;
  name: string;
  eyebrow?: string;
  scene?: string;
  environment?: string;
  purpose?: string;
  benefits?: string[];
  ambience?: string;
}

const DesktopCollectionLayout = memo(function DesktopCollectionLayout({
  collection,
  items,
  otherChapters,
  ratingsMap,
}: {
  collection: CollectionData;
  items: Product[];
  otherChapters: CollectionData[];
  ratingsMap: Record<string, { avg: number; count: number }>;
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<string>("featured");

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let result = items.filter((p) => {
      const matchesCategory =
        categoryFilter === "all" ||
        getProductCollections(p).includes(categoryFilter as ThemeKey);
      const matchesSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        (p.tagline || "").toLowerCase().includes(q) ||
        (p.category || "").toLowerCase().includes(q) ||
        (p.ingredients || []).some((ing) => ing.toLowerCase().includes(q));
      return matchesCategory && matchesSearch;
    });

    result = [...result];
    if (sortBy === "price-asc") {
      result.sort((a, b) => (a.price || Infinity) - (b.price || Infinity));
    } else if (sortBy === "price-desc") {
      result.sort((a, b) => (b.price || 0) - (a.price || 0));
    } else if (sortBy === "name-asc") {
      result.sort((a, b) => a.name.localeCompare(b.name));
    }
    return result;
  }, [items, searchQuery, categoryFilter, sortBy]);

  return (
    <>
      {/* Cinematic environment */}
      <section className="relative flex min-h-[78svh] items-end overflow-hidden pt-28">
        <motion.img
          key={collection.slug}
          src={collection.image}
          alt={collection.name}
          initial={{ scale: 1.08, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1] }}
          width={1600}
          height={1000}
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-black/30 via-transparent to-[color:var(--ivory)]" />
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(70% 50% at 50% 100%, color-mix(in oklab, var(--theme) 30%, transparent), transparent 70%)",
          }}
        />
        <div className="relative z-10 mx-auto w-full max-w-[1400px] px-6 pb-16 text-[color:var(--ivory)] md:px-12">
          <Reveal
            preset="label"
            delay={0.05}
            className="text-eyebrow text-white/90 drop-shadow-[0_2px_12px_rgba(0,0,0,0.35)]"
          >
            {collection.eyebrow} · {collection.scene}
          </Reveal>
          <SplitText
            as="h1"
            text={collection.name}
            delay={0.12}
            className="text-display mt-4 max-w-[16ch] text-5xl md:text-6xl lg:text-7xl leading-[0.98] text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.35)]"
          />
          <Reveal
            as="p"
            preset="paragraph"
            delay={0.2}
            className="mt-5 max-w-xl text-lg text-white/95 drop-shadow-[0_2px_12px_rgba(0,0,0,0.35)]"
          >
            {collection.environment}
          </Reveal>
        </div>
      </section>

      {/* Purpose */}
      <section className="relative py-20">
        <div className="mx-auto grid max-w-[1400px] gap-12 px-6 md:grid-cols-[1fr_1.4fr] md:px-12">
          <div>
            <Reveal preset="label" className="text-eyebrow text-[color:var(--muted-foreground)]">
              Purpose
            </Reveal>
            <SplitText
              as="h2"
              text={collection.purpose || ""}
              delay={0.08}
              className="text-display mt-3 text-3xl md:text-4xl leading-tight"
            />
          </div>
          <ul className="space-y-5">
            {(collection.benefits || []).map((b: string, i: number) => (
              <li
                key={b}
                className="flex items-start gap-6 border-b border-[color:var(--border)] pb-5"
              >
                <span className="text-eyebrow mt-1 text-[color:var(--gold)]">0{i + 1}</span>
                <span className="text-display text-2xl">{b}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Products Discovery Grid */}
      <section className="relative py-12" id="products">
        <div className="mx-auto max-w-[1400px] px-6 md:px-12">
          <div className="ornament-rule text-eyebrow mb-4">The Collection</div>
          <p className="text-center text-xs uppercase tracking-[0.22em] text-[color:var(--muted-foreground)] mb-10">
            Showing {filteredItems.length} of {items.length}{" "}
            {items.length === 1 ? "Product" : "Products"}
          </p>

          {/* Search, Category Filter & Sort Toolbar */}
          <div className="mb-10 flex flex-col gap-4 rounded-2xl border border-[color:var(--border)] bg-[color:var(--card)]/70 p-4 md:p-5 backdrop-blur-sm">
            <div className="flex flex-col md:flex-row gap-4 justify-between items-stretch md:items-center">
              <div className="relative flex-1 max-w-md">
                <Search
                  size={16}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[color:var(--muted-foreground)]"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by product name or ingredient..."
                  className="w-full rounded-full border border-[color:var(--border)] bg-[color:var(--background)] pl-10 pr-9 py-2.5 text-sm outline-none focus:border-[color:var(--gold)] transition-colors"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    aria-label="Clear search"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[color:var(--muted-foreground)] hover:text-[color:var(--foreground)]"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              <div className="relative w-full md:w-56">
                <SlidersHorizontal
                  size={15}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[color:var(--muted-foreground)] pointer-events-none"
                />
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  aria-label="Sort products"
                  className="w-full rounded-full border border-[color:var(--border)] bg-[color:var(--background)] pl-10 pr-6 py-2.5 text-sm outline-none focus:border-[color:var(--gold)] transition-colors cursor-pointer"
                >
                  <option value="featured">Featured</option>
                  <option value="price-asc">Price: Low to High</option>
                  <option value="price-desc">Price: High to Low</option>
                  <option value="name-asc">Name: A to Z</option>
                </select>
              </div>
            </div>

            {collection.slug === "all" && (
              <div className="flex flex-wrap gap-2 pt-2 border-t border-[color:var(--border)]/60">
                <button
                  type="button"
                  onClick={() => setCategoryFilter("all")}
                  className={`px-4 py-1.5 rounded-full text-xs uppercase tracking-wider font-medium transition-colors ${
                    categoryFilter === "all"
                      ? "bg-[color:var(--forest)] text-[color:var(--ivory)]"
                      : "border border-[color:var(--border)] text-[color:var(--muted-foreground)] hover:border-[color:var(--gold)]"
                  }`}
                >
                  All
                </button>
                {collections.map((c) => (
                  <button
                    type="button"
                    key={c.slug}
                    onClick={() => setCategoryFilter(c.slug)}
                    className={`px-4 py-1.5 rounded-full text-xs uppercase tracking-wider font-medium transition-colors ${
                      categoryFilter === c.slug
                        ? "bg-[color:var(--forest)] text-[color:var(--ivory)]"
                        : "border border-[color:var(--border)] text-[color:var(--muted-foreground)] hover:border-[color:var(--gold)]"
                    }`}
                  >
                    {c.name}
                  </button>
                ))}
              </div>
            )}
          </div>

          {filteredItems.length === 0 ? (
            <div className="rounded-2xl border border-[color:var(--border)] bg-[color:var(--card)]/60 p-16 text-center">
              <p className="text-display text-2xl text-[color:var(--foreground)]">
                No matching products found
              </p>
              <p className="mt-2 text-sm text-[color:var(--muted-foreground)]">
                Try another search term or clear your active filters.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setCategoryFilter("all");
                  setSortBy("featured");
                }}
                className="btn-lux mt-6"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="grid gap-8 md:grid-cols-2 lg:grid-cols-3">
              {filteredItems.map((p: Product, i: number) => (
                <ProductCard
                  key={p.slug}
                  product={p}
                  index={i}
                  rating={ratingsMap[p.id]?.avg}
                  reviewCount={ratingsMap[p.id]?.count}
                />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Chapter navigation */}
      <section className="relative py-24">
        <div className="mx-auto max-w-[1400px] px-6 md:px-12">
          <Reveal preset="label" className="text-eyebrow mb-8 text-[color:var(--muted-foreground)]">
            Continue the journey
          </Reveal>
          <div className="grid gap-4 md:grid-cols-3 lg:grid-cols-5">
            {otherChapters.slice(0, 5).map((c: CollectionData) => (
              <Link
                key={c.slug}
                to="/collections/$slug"
                params={{ slug: c.slug }}
                className="group relative aspect-[4/5] overflow-hidden rounded-xl"
              >
                <img
                  src={resolveImageUrl(c.image)}
                  alt={c.name}
                  loading="lazy"
                  width={600}
                  height={750}
                  className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-5 text-white">
                  <div className="text-eyebrow text-white/65 text-[10px]">{c.eyebrow}</div>
                  <div className="text-display mt-1.5 text-xl">{c.name}</div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </>
  );
});
