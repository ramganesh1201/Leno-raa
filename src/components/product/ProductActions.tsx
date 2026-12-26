import { Heart, ShoppingBag, CreditCard, Check, Minus, Plus } from "lucide-react";
import { useState } from "react";

interface ProductActionsProps {
  onAdd: (quantity: number) => void;
  onSave: () => void;
  isSaved: boolean;
  onBuyNow: (quantity: number) => void;
  isAdding?: boolean;
  isSaving?: boolean;
  canOrder?: boolean;
  unavailableLabel?: string;
}

export function ProductActions({
  onAdd,
  onSave,
  isSaved,
  onBuyNow,
  isAdding,
  isSaving,
  canOrder = true,
  unavailableLabel = "Coming Soon",
}: ProductActionsProps) {
  const [buying, setBuying] = useState(false);
  const [quantity, setQuantity] = useState(1);

  const handleAdd = () => {
    if (!canOrder) return;
    onAdd(quantity);
  };

  const handleBuyNow = () => {
    if (!canOrder) return;
    setBuying(true);
    setTimeout(() => {
      onBuyNow(quantity);
      setBuying(false);
    }, 350);
  };

  return (
    <div className="mt-8 flex flex-col gap-4 w-full">
      {/* Quantity Selector */}
      {canOrder && (
        <div className="flex items-center gap-4">
          <span className="text-xs uppercase tracking-[0.2em] text-[color:var(--muted-foreground)] font-medium">
            Quantity
          </span>
          <div className="flex items-center rounded-xl border border-[color:var(--border)] bg-[color:var(--background)] px-1.5 py-1 shadow-xs">
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              disabled={quantity <= 1}
              aria-label="Decrease quantity"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[color:var(--foreground)] transition-colors hover:bg-[color:var(--muted)] disabled:opacity-40"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <span className="w-10 text-center text-sm font-semibold">{quantity}</span>
            <button
              type="button"
              onClick={() => setQuantity((q) => q + 1)}
              aria-label="Increase quantity"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[color:var(--foreground)] transition-colors hover:bg-[color:var(--muted)]"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      <div className="flex gap-3 w-full">
        <button
          type="button"
          onClick={handleAdd}
          disabled={!canOrder || isAdding}
          className={`relative flex-1 flex h-13 items-center justify-center gap-2 overflow-hidden rounded-xl text-[13px] font-medium uppercase tracking-[0.12em] transition-all duration-200 ${
            canOrder
              ? "bg-[color:var(--forest)] text-[color:var(--ivory)] shadow-sm hover:shadow-md hover:brightness-110 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98] disabled:opacity-80"
              : "bg-[color:var(--muted)] text-[color:var(--muted-foreground)] border border-[color:var(--border)] cursor-not-allowed"
          }`}
        >
          {isAdding ? (
            <div className="h-4 w-4 animate-spin rounded-full border-2 border-[color:var(--background)]/20 border-t-[color:var(--background)]" />
          ) : (
            <span className="flex items-center gap-2">
              <ShoppingBag className="h-4 w-4" />
              {canOrder ? "Add to Bag" : unavailableLabel}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={onSave}
          disabled={isSaving}
          aria-label={isSaved ? "Remove from wishlist" : "Save to wishlist"}
          className={`flex h-13 w-13 shrink-0 items-center justify-center rounded-xl border border-[color:var(--border)] bg-[color:var(--background)] transition-all duration-200 hover:border-[color:var(--gold)] hover:-translate-y-0.5 disabled:opacity-50 ${
            isSaved
              ? "text-[color:var(--gold)] border-[color:var(--gold)]/50 bg-[color:var(--gold)]/10"
              : "text-[color:var(--foreground)]"
          }`}
        >
          <Heart className={`h-5 w-5 ${isSaved ? "fill-current" : ""}`} />
        </button>
      </div>

      {canOrder && (
        <button
          type="button"
          onClick={handleBuyNow}
          disabled={buying}
          className="relative flex h-13 w-full items-center justify-center gap-2 overflow-hidden rounded-xl bg-[color:var(--gold)] text-[13px] font-semibold uppercase tracking-[0.12em] text-white shadow-md shadow-[color:var(--gold)]/20 transition-all duration-200 hover:shadow-lg hover:brightness-105 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98]"
        >
          {buying ? (
            <div className="h-4 w-4 animate-spin rounded-full border-2 border-white/20 border-t-white" />
          ) : (
            <span className="flex items-center gap-2">
              <CreditCard className="h-4 w-4" /> Buy Now
            </span>
          )}
        </button>
      )}

      {/* Delivery Info */}
      <div className="mt-4 grid grid-cols-2 gap-y-3 gap-x-2 text-[11px] uppercase tracking-wider text-[color:var(--muted-foreground)] opacity-90">
        <span className="flex items-center gap-2">
          <Check className="h-3.5 w-3.5 text-[color:var(--gold)] shrink-0" strokeWidth={2} />
          Free Shipping ₹1,000+
        </span>
        <span className="flex items-center gap-2">
          <Check className="h-3.5 w-3.5 text-[color:var(--gold)] shrink-0" strokeWidth={2} />
          ₹70 below ₹1,000
        </span>
        <span className="flex items-center gap-2">
          <Check className="h-3.5 w-3.5 text-[color:var(--gold)] shrink-0" strokeWidth={2} />
          Small Batch Crafted
        </span>
        <span className="flex items-center gap-2">
          <Check className="h-3.5 w-3.5 text-[color:var(--gold)] shrink-0" strokeWidth={2} />
          Secure Payment
        </span>
      </div>
    </div>
  );
}
