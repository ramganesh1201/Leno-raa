import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { resolveImageUrl } from "@/lib/imageResolver";

interface StickyPurchasePanelProps {
  productName: string;
  price: number;
  onAdd: () => void;
  onBuyNow: () => void;
  image?: string;
}

export function StickyPurchasePanel({
  productName,
  price,
  onAdd,
  onBuyNow,
  image,
}: StickyPurchasePanelProps) {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    let ticking = false;
    const handleScroll = () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          const pastHero = window.scrollY > 800;
          setIsVisible((prev) => (prev !== pastHero ? pastHero : prev));
          ticking = false;
        });
        ticking = true;
      }
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
          initial={{ y: "100%" }}
          animate={{ y: 0 }}
          exit={{ y: "100%" }}
          transition={{ type: "spring", damping: 25, stiffness: 200 }}
          className="fixed bottom-0 left-0 right-0 z-50 border-t border-[color:var(--border)] bg-[color:var(--background)]/85 px-4 md:px-4 pt-4 pb-[calc(16px+env(safe-area-inset-bottom))] shadow-[0_-10px_40px_rgba(0,0,0,0.05)] backdrop-blur-2xl md:bottom-auto md:top-0 md:border-b md:border-t-0 md:shadow-[0_10px_40px_rgba(0,0,0,0.05)] md:pb-4 md:backdrop-blur-xl"
        >
          <div className="mx-auto flex max-w-[1400px] items-center justify-between px-2 md:px-12">
            <div className="hidden md:flex items-center gap-4">
              {image && (
                <img src={resolveImageUrl(image)} alt={productName} className="h-12 w-12 rounded-md object-cover" />
              )}
              <div>
                <div className="font-serif text-lg">{productName}</div>
                <div className="text-xs text-[color:var(--muted-foreground)]">
                  ₹{new Intl.NumberFormat("en-IN").format(price)}
                </div>
              </div>
            </div>

            <div className="flex w-full gap-3 md:w-auto items-center">
              <div className="md:hidden flex flex-col mr-2 w-1/3">
                <span className="text-[10px] text-[color:var(--muted-foreground)] uppercase tracking-widest">
                  Total
                </span>
                <span className="text-xl">₹{new Intl.NumberFormat("en-IN").format(price)}</span>
              </div>
              <button
                onClick={onAdd}
                className="flex-1 rounded-xl border border-[color:var(--border)] bg-[color:var(--background)] px-4 py-3 text-xs font-medium uppercase tracking-[0.1em] transition-all duration-200 hover:border-[color:var(--gold)] hover:-translate-y-0.5 md:flex-none whitespace-nowrap"
              >
                Add to Bag
              </button>
              <button
                onClick={onBuyNow}
                className="flex-1 rounded-xl bg-[color:var(--forest)] px-6 py-3 text-xs font-medium uppercase tracking-[0.1em] text-[color:var(--ivory)] shadow-sm transition-all duration-200 hover:shadow-md hover:brightness-110 hover:-translate-y-0.5 md:flex-none whitespace-nowrap"
              >
                Buy Now
              </button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
