import { Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { memo } from "react";
import type { Product } from "@/lib/catalog";
import { resolveImageUrl, isPromoProductImage } from "@/lib/imageResolver";
import { useShop } from "@/lib/store";
import { useAuth } from "@/hooks/useAuth";
import { useWishlist } from "@/hooks/useWishlist";
import { useCart } from "@/hooks/useCart";
import { Star, Heart, ShoppingBag, ArrowUpRight } from "lucide-react";
import { toast } from "sonner";

function getSkinType(product: Product): string | null {
  if (product.skinType) return product.skinType;
  const name = (product.name || "").toLowerCase();
  if (name.includes("menthol")) return "Combination / Oily";
  if (name.includes("orange")) return "Combination / Oily";
  if (name.includes("lavender")) return "Dry / Sensitive";
  if (name.includes("aloe vera gel")) return "All Skin Types";
  if (name.includes("aloe vera")) return "Dry / Sensitive";
  if (name.includes("tomato")) return "Normal / Combination / Sensitive";
  if (name.includes("manjichandan")) return "All Skin Types";
  if (name.includes("charcoal")) return "Oily / Acne Prone";
  if (name.includes("nalpa glow")) return "Dry / Normal";
  if (name.includes("ayurvedic herbal")) return "Sensitive / Oily";
  if (name.includes("coffee latte")) return "Oily / Acne Prone";
  if (name.includes("suvarna glow oil")) return "Herbal Skincare Oil";
  if (name.includes("rose butterfly blush") || name.includes("rose petals")) return "Cold Process Soap";
  if (name.includes("kuppi amrut")) return "Dry Skin";
  return null;
}

export const ProductCard = memo(function ProductCard({
  product,
  index = 0,
  rating,
  reviewCount,
}: {
  product: Product;
  index?: number;
  rating?: number;
  reviewCount?: number;
}) {
  const { user } = useAuth();
  const { wishlist: supabaseWishlist, toggleWishlist: toggleSupabaseWishlist } = useWishlist();
  const { addToCart } = useCart();

  const localToggleWishlist = useShop((s) => s.toggleWishlist);
  const localAddToCart = useShop((s) => s.addToCart);
  const localSaved = useShop((s) => s.wishlist.includes(product.slug));

  const saved = user ? supabaseWishlist.some((w) => w.product_id === product.id) : localSaved;

  const badgeLabel = getSkinType(product);
  const hasPrice = typeof product.price === "number" && product.price > 0;
  const isOutOfStock = hasPrice && typeof product.stock === "number" && product.stock <= 0;
  const canOrder = hasPrice && !isOutOfStock;
  const resolvedImage = resolveImageUrl(product.image);
  const isPromo = isPromoProductImage(product.image);
  const weightLabel =
    product.weight && !product.weight.toLowerCase().includes("admin")
      ? product.weight
      : product.collection === "oils"
        ? "15 ml"
        : hasPrice
          ? "90g"
          : "Weight TBA";

  const availabilityText = !hasPrice ? "Coming Soon" : isOutOfStock ? "Out of Stock" : "In Stock";
  const availabilityColor = !hasPrice
    ? "bg-amber-500/10 text-amber-800 border-amber-500/20"
    : isOutOfStock
      ? "bg-red-500/10 text-red-700 border-red-500/20"
      : "bg-emerald-500/10 text-emerald-800 border-emerald-500/20";

  const handleToggleWishlist = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (user) {
      toggleSupabaseWishlist.mutate(product.id);
    } else {
      localToggleWishlist(product.slug);
    }
  };

  const handleAddToCart = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!canOrder) {
      toast.info(
        !hasPrice
          ? "Price will be available soon — view details for full ingredient info."
          : "This product is currently out of stock.",
      );
      return;
    }
    if (user) {
      addToCart.mutate({ productId: product.id, quantity: 1 });
    } else {
      localAddToCart(product.slug, 1);
      toast.success(`Added ${product.name} to your bag`);
    }
  };

  return (
    <motion.article
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-30px" }}
      transition={{ duration: 0.55, delay: Math.min(index * 0.04, 0.2), ease: [0.22, 1, 0.36, 1] }}
      className="group relative flex flex-col h-full rounded-2xl border border-[color:var(--border)] bg-[color:var(--card)]/75 overflow-hidden shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-xl hover:border-[color:var(--gold)]/35"
      data-theme={product.collection}
    >
      <Link
        to="/products/$slug"
        params={{ slug: product.slug }}
        className={`relative aspect-square w-full overflow-hidden block ${
          isPromo ? "bg-[color:var(--ivory)]" : "bg-[color:var(--cream)]"
        }`}
      >
        {resolvedImage ? (
          <img
            src={resolvedImage}
            alt={`Leno-Raa ${product.name}`}
            loading="lazy"
            decoding="async"
            width={400}
            height={400}
            className={`h-full w-full transition-transform duration-700 ease-out group-hover:scale-105 ${
              isPromo ? "object-contain" : "object-cover"
            }`}
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-[color:var(--cream)] via-[color:var(--ivory)] to-[color:var(--sand)]/40">
            <span className="text-[10px] uppercase tracking-[0.28em] text-[color:var(--gold)]">
              {product.category || "Leno-Raa"}
            </span>
            <span className="text-display text-xl md:text-2xl text-[color:var(--foreground)]/75 mt-2">
              {product.name}
            </span>
            <span className="mt-3 text-[10px] uppercase tracking-[0.2em] text-[color:var(--muted-foreground)] border border-[color:var(--border)] rounded-full px-3 py-1 bg-white/60">
              Image Coming Soon
            </span>
          </div>
        )}

        {/* Top Left Badge */}
        {badgeLabel && (
          <div className="absolute top-3 left-3 z-10 bg-white/88 backdrop-blur-md shadow-sm border border-white/50 px-2.5 py-1 rounded-full pointer-events-none max-w-[70%]">
            <span className="block truncate text-[9px] md:text-[10px] uppercase tracking-[0.16em] font-medium text-[color:var(--foreground)]/85 leading-none">
              {badgeLabel}
            </span>
          </div>
        )}

        {/* Wishlist button */}
        <button
          type="button"
          onClick={handleToggleWishlist}
          aria-label={saved ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
          className="absolute top-3 right-3 z-10 grid h-9 w-9 place-items-center rounded-full bg-white/85 backdrop-blur-md shadow-sm transition-all hover:bg-white hover:scale-105 active:scale-95 cursor-pointer"
        >
          <Heart
            size={16}
            strokeWidth={1.6}
            className={`transition-colors ${
              saved ? "text-[color:var(--gold)] fill-[color:var(--gold)]" : "text-[color:var(--charcoal)]/65"
            }`}
          />
        </button>

        {/* Availability pill */}
        <div className="absolute bottom-3 left-3 z-10">
          <span
            className={`inline-flex items-center px-2.5 py-1 rounded-full text-[9px] uppercase tracking-[0.16em] font-medium border backdrop-blur-sm ${availabilityColor}`}
          >
            {availabilityText}
          </span>
        </div>
      </Link>

      {/* Card Content */}
      <div className="flex flex-1 flex-col p-4 md:p-5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <Link
              to="/products/$slug"
              params={{ slug: product.slug }}
              className="text-display text-lg md:text-xl leading-snug text-[color:var(--foreground)] hover:text-[color:var(--gold)] transition-colors line-clamp-1"
            >
              {product.name}
            </Link>
            <div className="mt-1 flex items-center gap-2 text-[10px] uppercase tracking-[0.16em] text-[color:var(--muted-foreground)]">
              <span>{weightLabel}</span>
              {reviewCount && reviewCount > 0 ? (
                <>
                  <span>·</span>
                  <span className="inline-flex items-center gap-0.5 text-[color:var(--foreground)] font-medium">
                    <Star className="w-3 h-3 fill-[color:var(--gold)] text-[color:var(--gold)]" />
                    {rating} ({reviewCount})
                  </span>
                </>
              ) : null}
            </div>
          </div>
          <div className="text-right shrink-0">
            {hasPrice ? (
              <span className="text-base font-semibold tracking-normal text-[color:var(--foreground)]">
                ₹{new Intl.NumberFormat("en-IN").format(product.price)}
              </span>
            ) : (
              <span className="text-[10px] uppercase tracking-widest text-[color:var(--muted-foreground)] font-medium">
                TBA
              </span>
            )}
          </div>
        </div>

        <p className="mt-2.5 text-xs md:text-sm text-[color:var(--muted-foreground)] leading-relaxed line-clamp-2">
          {product.tagline || product.description}
        </p>

        {/* Actions */}
        <div className="mt-auto pt-4 flex items-center gap-2">
          <button
            type="button"
            onClick={handleAddToCart}
            disabled={!canOrder || (user ? addToCart.isPending : false)}
            className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl py-2.5 px-3 text-[11px] uppercase tracking-[0.1em] font-medium transition-all duration-300 ${
              canOrder
                ? "bg-[color:var(--forest)] text-[color:var(--ivory)] shadow-sm hover:shadow-md hover:brightness-110 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98]"
                : "bg-[color:var(--muted)] text-[color:var(--muted-foreground)] cursor-not-allowed border border-[color:var(--border)]"
            }`}
          >
            <ShoppingBag size={13} strokeWidth={1.6} />
            {canOrder ? "Add to Cart" : availabilityText}
          </button>
          <Link
            to="/products/$slug"
            params={{ slug: product.slug }}
            aria-label={`View details for ${product.name}`}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[color:var(--border)] bg-[color:var(--background)] text-[color:var(--foreground)] hover:border-[color:var(--gold)] hover:text-[color:var(--gold)] hover:-translate-y-0.5 transition-all duration-300"
          >
            <ArrowUpRight size={15} strokeWidth={1.6} />
          </Link>
        </div>
      </div>
    </motion.article>
  );
});
