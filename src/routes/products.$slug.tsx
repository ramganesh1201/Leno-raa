import { LuxuryEditorialCollections } from "@/components/home/LuxuryEditorialCollections";
import { createFileRoute, Link, notFound, useNavigate } from "@tanstack/react-router";
import { generateMetadata } from "@/lib/seo/metadata";
import { generateSchema } from "@/lib/seo/schema";
import { useEffect } from "react";
import { getCollection } from "@/lib/catalog";
import { productService } from "@/services/product.service";
import { useShop, useTheme } from "@/lib/store";
import { useAuth } from "@/hooks/useAuth";
import { useCart } from "@/hooks/useCart";
import { useWishlist } from "@/hooks/useWishlist";
import { SplitText } from "@/components/immersive/SplitText";
import { Reveal } from "@/components/immersive/Reveal";
import { ProductEnvironment } from "@/components/product/ProductEnvironment";
import { ProductGallery } from "@/components/product/ProductGallery";
import { FloatingBenefits } from "@/components/product/FloatingBenefits";
import { RatingStars } from "@/components/product/RatingStars";
import { ProductActions } from "@/components/product/ProductActions";
import { TrustBadges } from "@/components/product/TrustBadges";
import { InteractiveIngredients } from "@/components/product/InteractiveIngredients";
import { ExpandableInfo } from "@/components/product/ExpandableInfo";
import { CategoryProductDetails, detectProductCategory } from "@/components/product/CategoryProductDetails";
import { CustomerReviews } from "@/components/product/CustomerReviews";
import { StickyPurchasePanel } from "@/components/product/StickyPurchasePanel";
import { ProductSkeleton } from "@/components/product/ProductSkeleton";
import { ProductRecommendations } from "@/components/ProductRecommendations/ProductRecommendations";
import { useReviews } from "@/hooks/useReviews";
import { toast } from "sonner";
import { Package, Droplets, Sparkles, CheckCircle2 } from "lucide-react";

export const Route = createFileRoute("/products/$slug")({
  loader: async ({ params }) => {
    const product = await productService.getProductBySlug(params.slug);
    if (!product) throw notFound();
    const collection =
      getCollection(product.collection) ||
      ({
        id: "unknown",
        slug: product.collection || "all",
        name: product.category || "Collection",
        description: "",
        benefits: [],
        ambience: "mist",
      } as any);
    return { product, collection };
  },
  head: ({ loaderData }) => {
    if (!loaderData) {
      return { meta: [{ title: "Product not found — Leno-Raa" }] };
    }
    const { product, collection } = loaderData;
    return {
      meta: generateMetadata({
        title: `${product.name} — ${collection.name}`,
        description: product.description,
        path: `/products/${product.slug}`,
        image: product.image,
        type: "product",
      }),
      scripts: [
        {
          type: "application/ld+json",
          children: JSON.stringify(
            generateSchema.product({
              name: product.name,
              description: product.description,
              image: product.image,
              price: product.price,
              url: `/products/${product.slug}`,
            }),
          ),
        },
        {
          type: "application/ld+json",
          children: JSON.stringify(
            generateSchema.breadcrumb([
              { name: collection.name, url: `/collections/${collection.slug}` },
              { name: product.name, url: `/products/${product.slug}` },
            ]),
          ),
        },
      ],
    };
  },
  component: ProductPage,
  pendingComponent: ProductSkeleton,
  notFoundComponent: () => (
    <div className="pt-40 pb-32 text-center px-6">
      <h1 className="text-display text-4xl">Not in the atelier</h1>
      <p className="mt-3 text-sm text-[color:var(--muted-foreground)]">
        This product is unavailable or has been discontinued.
      </p>
      <Link to="/collections/$slug" params={{ slug: "all" }} className="btn-lux mt-8">
        Browse All Products
      </Link>
    </div>
  ),
});

function ProductPage() {
  const { product, collection } = Route.useLoaderData();
  const setTheme = useTheme((s) => s.setTheme);
  const addToLocalCart = useShop((s) => s.addToCart);
  const toggleLocalWishlist = useShop((s) => s.toggleWishlist);
  const markRecentlyViewed = useShop((s) => s.markRecentlyViewed);
  const localSaved = useShop((s) => s.wishlist.includes(product.slug));
  const { user } = useAuth();
  const { addToCart } = useCart();
  const { wishlist: supabaseWishlist, toggleWishlist: toggleSupabaseWishlist } = useWishlist();
  const navigate = useNavigate();

  const { reviews } = useReviews(product.id);
  const reviewCount = reviews.length;
  const averageRating =
    reviewCount > 0 ? reviews.reduce((acc, r) => acc + r.rating, 0) / reviewCount : 0;

  const saved = user ? supabaseWishlist.some((w) => w.product_id === product.id) : localSaved;
  const presentationCategory = detectProductCategory(product);
  const isOil = presentationCategory === "oil";
  const isAloeGel = presentationCategory === "gel";
  const hasPrice = typeof product.price === "number" && product.price > 0;
  const isOutOfStock = hasPrice && typeof product.stock === "number" && product.stock <= 0;
  const canOrder = hasPrice && !isOutOfStock;
  const unavailableLabel = !hasPrice ? "Price Coming Soon" : "Out of Stock";

  const weightLabel = product.weight || (isOil ? "15 ml" : isAloeGel ? "80 gm" : "90g");
  const packagingLabel =
    product.packaging ||
    (isOil
      ? "Amber glass dropper bottle"
      : isAloeGel
        ? "Sealed protective gel container"
        : "Hand-wrapped protective packaging");

  useEffect(() => {
    setTheme(collection.slug === "all" ? "default" : collection.slug, product.ambience);
    markRecentlyViewed(product.slug);
  }, [collection.slug, product.slug, product.ambience, setTheme, markRecentlyViewed]);

  const handleAdd = (qty: number = 1) => {
    if (!canOrder) return;
    if (user) {
      addToCart.mutate({ productId: product.id, quantity: qty });
    } else {
      addToLocalCart(product.slug, qty);
      toast.success(`Added ${qty} × ${product.name} to your bag`);
    }
  };

  const handleBuyNow = (qty: number = 1) => {
    if (!canOrder) return;
    if (user) {
      addToCart.mutate(
        { productId: product.id, quantity: qty },
        { onSuccess: () => navigate({ to: "/cart" }) },
      );
    } else {
      addToLocalCart(product.slug, qty);
      navigate({ to: "/cart" });
    }
  };

  const scrollToReviews = () => {
    document.getElementById("reviews")?.scrollIntoView({ behavior: "smooth" });
  };

  const hasImages = product.images && product.images.length > 0;
  const galleryImages = hasImages
    ? product.images!
    : product.image
      ? [product.image]
      : [];

  const howToUseSteps =
    product.howToUse && product.howToUse.length > 0
      ? product.howToUse
      : isOil
        ? [
            "Dispense a few drops using the glass dropper onto clean palms.",
            "Warm lightly between hands and gently massage onto the desired area.",
            "Perform a small patch test before regular use.",
            "Store closed and away from direct sunlight.",
          ]
        : isAloeGel
          ? [
              "Cleanse the skin gently and pat dry before application.",
              "Apply a small amount of gel evenly over the desired area.",
              "Allow to absorb naturally; avoid direct eye contact.",
              "Close tightly and store in a cool, dry place.",
            ]
          : [
              "Warm the bar between wet palms to create a soft lather.",
              "Apply gently over skin with smooth circular motions.",
              "Rinse thoroughly with clean water and pat dry.",
              "Store on a well-draining dish between uses.",
            ];

  const featureItems =
    product.features && product.features.length > 0
      ? product.features
      : isOil
        ? [
            "Herbal Ayurvedic skincare oil",
            "Amber glass dropper bottle",
            "Small-batch prepared by Leno-Raa",
          ]
        : isAloeGel
          ? [
              "Lightweight topical aloe vera gel",
              "Net quantity: 80 gm",
              "Suitable for all skin types",
            ]
          : [
              "Handmade cold-process soap bar",
              "Small-batch artisanal crafting",
              "Carefully curated botanical formula",
            ];

  const expandableItems = [
    {
      title: "How to Use",
      content: (
        <ol className="list-decimal pl-4 space-y-2">
          {howToUseSteps.map((step, i) => (
            <li key={i}>{step}</li>
          ))}
        </ol>
      ),
    },
    {
      title: "Product Features",
      content: (
        <ul className="space-y-2">
          {featureItems.map((feat, i) => (
            <li key={i} className="flex items-start gap-2">
              <CheckCircle2 size={14} className="text-[color:var(--gold)] shrink-0 mt-0.5" />
              <span>{feat}</span>
            </li>
          ))}
        </ul>
      ),
    },
    {
      title: "Product Information & Packaging",
      content: (
        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="rounded-xl border border-[color:var(--border)] p-3">
            <dt className="uppercase tracking-widest text-[color:var(--muted-foreground)]">Brand</dt>
            <dd className="mt-1 font-medium text-[color:var(--foreground)]">Leno-Raa</dd>
          </div>
          <div className="rounded-xl border border-[color:var(--border)] p-3">
            <dt className="uppercase tracking-widest text-[color:var(--muted-foreground)]">
              Category
            </dt>
            <dd className="mt-1 font-medium text-[color:var(--foreground)]">
              {product.category || (isOil ? "Herbal Ayurvedic Skincare Oil" : "Handmade Herbal Cold Process Soap")}
            </dd>
          </div>
          <div className="rounded-xl border border-[color:var(--border)] p-3">
            <dt className="uppercase tracking-widest text-[color:var(--muted-foreground)]">
              Weight / Size
            </dt>
            <dd className="mt-1 font-medium text-[color:var(--foreground)]">{weightLabel}</dd>
          </div>
          <div className="rounded-xl border border-[color:var(--border)] p-3">
            <dt className="uppercase tracking-widest text-[color:var(--muted-foreground)]">
              Packaging
            </dt>
            <dd className="mt-1 font-medium text-[color:var(--foreground)]">{packagingLabel}</dd>
          </div>
        </dl>
      ),
    },
    {
      title: "Shipping & Returns",
      content:
        "Standard shipping is ₹70 on orders below ₹1,000 and FREE on orders of ₹1,000 or above. Returns and damaged-package replacements are handled in accordance with our Refund and Shipping Policies.",
    },
  ];

  const MediaBlock = () =>
    galleryImages.length > 0 ? (
      <ProductGallery
        images={galleryImages}
        productName={product.name}
        benefits={<FloatingBenefits product={product} />}
      />
    ) : (
      <div className="aspect-[4/5] w-full rounded-[24px] border border-[color:var(--border)] bg-gradient-to-br from-[color:var(--cream)] via-[color:var(--ivory)] to-[color:var(--sand)]/40 flex flex-col items-center justify-center p-10 text-center shadow-sm">
        {isOil ? (
          <Droplets className="h-12 w-12 text-[color:var(--gold)]/70 mb-4" strokeWidth={1.3} />
        ) : (
          <Sparkles className="h-12 w-12 text-[color:var(--gold)]/70 mb-4" strokeWidth={1.3} />
        )}
        <div className="text-[11px] uppercase tracking-[0.28em] text-[color:var(--gold)]">
          {product.category || "Leno-Raa"}
        </div>
        <div className="text-display text-3xl text-[color:var(--foreground)] mt-3">
          {product.name}
        </div>
        <p className="mt-4 max-w-xs text-xs text-[color:var(--muted-foreground)] leading-relaxed">
          Product photography can be uploaded directly from the Admin Dashboard product editor.
        </p>
      </div>
    );

  return (
    <ProductEnvironment product={product} collectionImage={collection.image}>
      <div className="relative pt-28 md:pt-32 pb-16">
        <div className="mx-auto max-w-[1400px] px-6 md:px-12">
          <div className="grid gap-10 lg:gap-16 lg:grid-cols-[48%_1fr]">
            {/* Left Column: Gallery */}
            <div className="w-full">{MediaBlock()}</div>

            {/* Right Column: Details */}
            <div className="w-full lg:sticky lg:top-28 self-start pb-6">
              <Reveal preset="label" className="mb-4 flex flex-wrap items-center gap-3">
                <Link
                  to="/collections/$slug"
                  params={{ slug: collection.slug }}
                  className="text-eyebrow text-[color:var(--muted-foreground)] transition hover:text-[color:var(--gold)]"
                >
                  ← {collection.name}
                </Link>
                <span
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] uppercase tracking-widest font-medium border ${
                    !hasPrice
                      ? "bg-amber-500/10 text-amber-800 border-amber-500/20"
                      : isOutOfStock
                        ? "bg-red-500/10 text-red-700 border-red-500/20"
                        : "bg-emerald-500/10 text-emerald-800 border-emerald-500/20"
                  }`}
                >
                  {!hasPrice ? "Coming Soon" : isOutOfStock ? "Out of Stock" : "In Stock"}
                </span>
              </Reveal>

              <div className="text-[11px] uppercase tracking-[0.2em] text-[color:var(--gold)] mb-2">
                {product.category || (isOil ? "Herbal Ayurvedic Skincare Oil" : "Handmade Herbal Cold Process Soap")}
              </div>

              <SplitText
                as="h1"
                text={product.name}
                delay={0.08}
                className="text-display text-4xl md:text-5xl lg:text-6xl leading-[1.02]"
              />

              <div className="mt-4">
                <RatingStars rating={averageRating} count={reviewCount} onReviewsClick={scrollToReviews} />
              </div>

              {product.tagline && (
                <p className="mt-5 text-lg italic text-[color:var(--muted-foreground)]">
                  {product.tagline}
                </p>
              )}

              <p className="mt-4 text-sm md:text-base leading-relaxed text-[color:var(--muted-foreground)] max-w-[65ch]">
                {product.description}
              </p>

              <div className="mt-8 flex flex-wrap items-baseline gap-4 border-y border-[color:var(--border)] py-6">
                {hasPrice ? (
                  <div className="text-display text-4xl text-[color:var(--foreground)]">
                    ₹{new Intl.NumberFormat("en-IN").format(product.price)}
                  </div>
                ) : (
                  <div className="text-display text-2xl text-[color:var(--foreground)]">
                    Price Coming Soon
                  </div>
                )}
                <div className="flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-[color:var(--muted-foreground)]">
                  <Package size={14} className="text-[color:var(--gold)]" />
                  <span>{weightLabel}</span>
                </div>
              </div>

              <ProductActions
                onAdd={handleAdd}
                isAdding={addToCart.isPending}
                onSave={() => {
                  if (user) {
                    toggleSupabaseWishlist.mutate(product.id);
                  } else {
                    toggleLocalWishlist(product.slug);
                  }
                }}
                isSaving={toggleSupabaseWishlist.isPending}
                isSaved={saved}
                onBuyNow={handleBuyNow}
                canOrder={canOrder}
                unavailableLabel={unavailableLabel}
              />

              <div className="mt-10">
                <ExpandableInfo items={expandableItems} />
              </div>
            </div>
          </div>

          {/* Below-the-fold Editorial Sections */}
          <div className="mt-20 space-y-20">
            {/* About This Product */}
            <section className="rounded-3xl border border-[color:var(--border)] bg-[color:var(--card)]/70 p-6 md:p-12">
              <div className="text-eyebrow text-[color:var(--gold)] mb-3">About This Product</div>
              <h2 className="text-display text-3xl md:text-4xl">{product.name}</h2>
              <p className="mt-4 max-w-3xl text-base leading-relaxed text-[color:var(--muted-foreground)]">
                {product.description}
              </p>
              {product.notes && (
                <p className="mt-4 text-sm italic text-[color:var(--foreground)]/80">
                  Aroma & Notes: {product.notes}
                </p>
              )}
            </section>

            {/* Key Ingredients Showcase */}
            <section id="ingredients">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
                <div>
                  <div className="text-eyebrow text-[color:var(--gold)] mb-2">
                    Key Ingredients & Botanicals
                  </div>
                  <h2 className="text-display text-3xl md:text-4xl">
                    What Goes Into This {isOil ? "Oil" : isAloeGel ? "Gel" : "Bar"}
                  </h2>
                </div>
                {product.ingredients && product.ingredients.length > 0 && (
                  <div className="text-xs uppercase tracking-[0.2em] text-[color:var(--muted-foreground)]">
                    {product.ingredients.length} Listed Ingredients
                  </div>
                )}
              </div>
              <InteractiveIngredients
                ingredients={product.ingredients}
                emptyMessage="Ingredient details for this product are ready to be added through the Admin Dashboard."
              />
            </section>

            {/* Trust Badges */}
            <TrustBadges />
          </div>
        </div>
      </div>

      <CategoryProductDetails
        product={product}
        collectionName={collection.name}
        weightLabel={weightLabel}
      />

      <CustomerReviews productName={product.name} productId={product.id} />

      <ProductRecommendations currentProduct={product} />

      <div className="bg-black/5 dark:bg-white/5 py-12">
        <LuxuryEditorialCollections />
      </div>

      {canOrder && (
        <StickyPurchasePanel
          productName={product.name}
          price={product.price}
          onAdd={() => handleAdd(1)}
          onBuyNow={() => handleBuyNow(1)}
          image={product.image}
        />
      )}
    </ProductEnvironment>
  );
}
