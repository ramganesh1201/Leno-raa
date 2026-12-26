import { createFileRoute } from "@tanstack/react-router";
import { useState, useRef, useEffect } from "react";
import { useShop, type CustomDesign } from "@/lib/store";
import { SplitText } from "@/components/immersive/SplitText";
import { Reveal } from "@/components/immersive/Reveal";
import { motion, AnimatePresence } from "framer-motion";
import { Check, Heart, Minus, Plus, Sparkles, Info } from "lucide-react";
import { toast } from "sonner";

import { useAuth } from "@/hooks/useAuth";
import { useCustomizations } from "@/hooks/useCustomizations";
import { useCart } from "@/hooks/useCart";
import {
  CUSTOM_BASE_PRICE,
  CUSTOM_INTRO_MESSAGE,
  CUSTOM_MIN_ORDER_VALUE,
  CUSTOM_MIN_QUANTITY,
  CORE_ACTIVES,
  CORE_ACTIVE_PRICES,
  FRAGRANCES,
  FRAGRANCE_PRICES,
  SKIN_TYPES,
  SKIN_TYPE_PRICES,
  calculateCustomOrderEstimate,
  validateCustomOrderQuantity,
} from "@/lib/customization";

export const Route = createFileRoute("/customize")({
  head: () => ({
    meta: [
      { title: "Custom Soap Studio — Lenoraa" },
      {
        name: "description",
        content: CUSTOM_INTRO_MESSAGE,
      },
    ],
  }),
  component: CustomizePage,
});

function CustomizePage() {
  const saveLocalDesign = useShop((s) => s.saveDesign);
  const addLocalCustom = useShop((s) => s.addCustomToCart);

  const authHook = useAuth() || {};
  const { user, isLoading: isAuthLoading } = authHook;

  const customHook = useCustomizations() || {};
  const { addCustomization } = customHook;

  const cartHook = useCart() || {};
  const { addToCart } = cartHook;

  const [skinType, setSkinType] = useState<string>(SKIN_TYPES[0]);
  const [coreActive, setCoreActive] = useState<string>(CORE_ACTIVES[0]);
  const [fragrance, setFragrance] = useState<string>(FRAGRANCES[0]);
  const [quantity, setQuantity] = useState<number>(CUSTOM_MIN_QUANTITY);
  const [quantityInput, setQuantityInput] = useState<string>(String(CUSTOM_MIN_QUANTITY));
  const [quantityError, setQuantityError] = useState<string | null>(null);

  const [saved, setSaved] = useState(false);
  const [added, setAdded] = useState(false);

  const timeoutRefs = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => {
    return () => {
      timeoutRefs.current.forEach((id) => clearTimeout(id));
    };
  }, []);

  const estimate = calculateCustomOrderEstimate({
    skinType,
    coreActive,
    fragrance,
    quantity,
  });
  const unitPrice = estimate.unitPrice;
  const price = estimate.totalPrice;
  const name = "Bespoke Ritual";

  const handleQuantityChange = (nextVal: number) => {
    const safeVal = Number.isFinite(nextVal) ? Math.floor(nextVal) : CUSTOM_MIN_QUANTITY;
    if (safeVal < CUSTOM_MIN_QUANTITY) {
      setQuantity(CUSTOM_MIN_QUANTITY);
      setQuantityInput(String(CUSTOM_MIN_QUANTITY));
      setQuantityError(`Minimum custom order quantity is ${CUSTOM_MIN_QUANTITY} soaps.`);
      return;
    }
    setQuantity(safeVal);
    setQuantityInput(String(safeVal));
    setQuantityError(null);
  };

  const handleQuantityInput = (raw: string) => {
    setQuantityInput(raw);
    if (raw.trim() === "") {
      setQuantityError(`Please enter at least ${CUSTOM_MIN_QUANTITY} soaps.`);
      return;
    }
    const parsed = Number(raw);
    const validation = validateCustomOrderQuantity(parsed);
    if (!validation.valid) {
      setQuantityError(validation.error || `Minimum order quantity is ${CUSTOM_MIN_QUANTITY} soaps.`);
      return;
    }
    setQuantity(parsed);
    setQuantityError(null);
  };

  const buildDesign = (): CustomDesign => ({
    id: Math.random().toString(36).slice(2, 10),
    name,
    skin_type: skinType,
    core_active: coreActive,
    fragrance,
    shape: "Legacy",
    color: "Legacy",
    packaging: "Legacy",
    estimated_price: unitPrice,
    createdAt: Date.now(),
  });

  const ensureValidQuantity = (): number | null => {
    const parsed = Number(quantityInput);
    const validation = validateCustomOrderQuantity(parsed);
    if (!validation.valid) {
      const msg =
        validation.error || `Minimum custom order quantity is ${CUSTOM_MIN_QUANTITY} soaps.`;
      setQuantityError(msg);
      toast.error(msg);
      return null;
    }
    setQuantityError(null);
    return parsed;
  };

  const handleSaveDesign = async () => {
    try {
      if (user && addCustomization) {
        await addCustomization.mutateAsync({
          base_soap: "Legacy",
          shape: "Legacy",
          size: "Legacy",
          color: "Legacy",
          packaging: "Legacy",
          skin_type: skinType,
          core_active: coreActive,
          fragrance: fragrance,
          essential_oils: [],
          ingredients: [],
          engraving_text: null,
          gift_wrap: false,
          preview_image: null,
          notes: null,
          estimated_price: unitPrice,
        });
      } else if (saveLocalDesign) {
        saveLocalDesign(buildDesign());
      }
      setSaved(true);
      toast.success("Custom soap design saved");
      const tid = setTimeout(() => setSaved(false), 2000);
      timeoutRefs.current.push(tid);
    } catch (err: any) {
      console.error("Failed to save customization:", err);
      toast.error(err?.message || "Failed to save design");
    }
  };

  const handleAddToBag = async () => {
    const validQty = ensureValidQuantity();
    if (!validQty) return;

    try {
      if (user && addCustomization && addToCart) {
        const custom = await addCustomization.mutateAsync({
          base_soap: "Legacy",
          shape: "Legacy",
          size: "Legacy",
          color: "Legacy",
          packaging: "Legacy",
          skin_type: skinType,
          core_active: coreActive,
          fragrance: fragrance,
          essential_oils: [],
          ingredients: [],
          engraving_text: null,
          gift_wrap: false,
          preview_image: null,
          notes: null,
          estimated_price: unitPrice,
        });
        await addToCart.mutateAsync({
          productId: null,
          quantity: validQty,
          customizationId: custom.id,
        });
      } else if (addLocalCustom) {
        const d = buildDesign();
        addLocalCustom(d, validQty);
        toast.success(`Added ${validQty} custom soaps to your bag`);
      }
      setAdded(true);
      const tid = setTimeout(() => setAdded(false), 2000);
      timeoutRefs.current.push(tid);
    } catch (err: any) {
      console.error("Failed to add to cart:", err);
      toast.error(err?.message || "Failed to add custom order to bag");
    }
  };

  const isSaving = addCustomization?.isPending || false;
  const isAdding = addToCart?.isPending || false;
  const displayQty = quantityError ? CUSTOM_MIN_QUANTITY : quantity;
  const displayTotal = unitPrice * displayQty;

  return (
    <div className="relative pt-28 md:pt-32">
      <div className="mx-auto max-w-[1440px] px-6 md:px-12">
        <Reveal preset="label" className="text-eyebrow text-[color:var(--muted-foreground)]">
          The Studio
        </Reveal>
        <SplitText
          as="h1"
          text="Design your own ritual."
          delay={0.1}
          className="text-display mt-3 text-3xl md:text-5xl"
        />
        <Reveal
          as="p"
          preset="paragraph"
          delay={0.2}
          className="mt-4 max-w-2xl text-[color:var(--muted-foreground)] leading-relaxed"
        >
          {CUSTOM_INTRO_MESSAGE}
        </Reveal>

        {/* Key Custom Order Rules Summary */}
        <div className="mt-8 grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
          <div className="surface-glass rounded-xl p-4 border border-[color:var(--border)]">
            <div className="text-[10px] uppercase tracking-[0.2em] text-[color:var(--muted-foreground)]">
              Starting Price
            </div>
            <div className="text-display text-2xl mt-1">₹{CUSTOM_BASE_PRICE}</div>
            <div className="text-xs text-[color:var(--muted-foreground)] mt-0.5">per soap</div>
          </div>
          <div className="surface-glass rounded-xl p-4 border border-[color:var(--border)]">
            <div className="text-[10px] uppercase tracking-[0.2em] text-[color:var(--muted-foreground)]">
              Minimum Order
            </div>
            <div className="text-display text-2xl mt-1">{CUSTOM_MIN_QUANTITY} soaps</div>
            <div className="text-xs text-[color:var(--muted-foreground)] mt-0.5">
              small-batch poured
            </div>
          </div>
          <div className="surface-glass rounded-xl p-4 border border-[color:var(--border)]">
            <div className="text-[10px] uppercase tracking-[0.2em] text-[color:var(--muted-foreground)]">
              Starting Total
            </div>
            <div className="text-display text-2xl mt-1">
              ₹{new Intl.NumberFormat("en-IN").format(CUSTOM_MIN_ORDER_VALUE)}
            </div>
            <div className="text-xs text-[color:var(--muted-foreground)] mt-0.5">
              {CUSTOM_MIN_QUANTITY} × ₹{CUSTOM_BASE_PRICE} base
            </div>
          </div>
          <div className="surface-glass rounded-xl p-4 border border-[color:var(--gold)]/30 bg-[color:var(--gold)]/5">
            <div className="text-[10px] uppercase tracking-[0.2em] text-[color:var(--gold)]">
              Estimated Total
            </div>
            <div className="text-display text-2xl mt-1 text-[color:var(--foreground)]">
              ₹{new Intl.NumberFormat("en-IN").format(displayTotal)}
            </div>
            <div className="text-xs text-[color:var(--muted-foreground)] mt-0.5">
              {displayQty} × ₹{unitPrice}/soap
            </div>
          </div>
        </div>

        <div className="mt-10 md:mt-14 grid gap-8 md:gap-16 md:grid-cols-[1.05fr_1fr]">
          {/* Preview */}
          <div className="relative md:sticky md:top-28 md:self-start">
            <div className="relative">
              {/* Luxury Minimal Preview */}
              <div className="relative h-[260px] md:h-auto md:aspect-[4/5] w-full max-w-[400px] mx-auto overflow-hidden shadow-xl md:shadow-2xl transition-all duration-700 bg-[color:var(--foreground)] rounded-[2rem] md:rounded-2xl flex items-center justify-center">
                <div className="absolute inset-0 bg-gradient-to-br from-white/10 to-transparent mix-blend-overlay" />
                <AnimatePresence mode="wait">
                  <motion.div
                    key={`${coreActive}-${fragrance}`}
                    initial={{ opacity: 0, filter: "blur(4px)" }}
                    animate={{ opacity: 1, filter: "blur(0px)" }}
                    exit={{ opacity: 0, filter: "blur(4px)" }}
                    transition={{ duration: 0.35 }}
                    className="text-center p-8 z-10"
                  >
                    <Sparkles className="w-5 h-5 text-[color:var(--gold)] mx-auto mb-4 opacity-80" strokeWidth={1.5} />
                    <div className="text-[color:var(--background)] font-light text-2xl tracking-[0.25em] uppercase opacity-95">
                      {coreActive}
                    </div>
                    <div className="text-[color:var(--background)]/70 text-xs uppercase tracking-[0.2em] mt-3">
                      {fragrance}
                    </div>
                    <div className="text-[color:var(--gold)] text-[10px] uppercase tracking-[0.25em] mt-6 pt-6 border-t border-[color:var(--background)]/20">
                      Bespoke Formulation
                    </div>
                  </motion.div>
                </AnimatePresence>
              </div>

              <div className="mt-8 flex flex-col md:flex-row md:items-baseline md:justify-between gap-4 md:gap-0">
                <div>
                  <div className="text-display text-3xl">{name}</div>
                  <div className="text-[10px] md:text-xs uppercase tracking-[0.24em] text-[color:var(--muted-foreground)] mt-2">
                    {skinType} · {coreActive}
                  </div>
                  <div className="md:hidden text-sm text-[color:var(--muted-foreground)] mt-4 leading-relaxed pr-4">
                    A personalized botanical blend designed for {skinType.toLowerCase()}.
                    Handcrafted with {coreActive.toLowerCase()} and {fragrance.toLowerCase()}.
                  </div>
                </div>
                <div className="hidden md:block text-right">
                  <div className="text-display text-2xl">
                    ₹{new Intl.NumberFormat("en-IN").format(displayTotal)}
                  </div>
                  <div className="text-[10px] uppercase tracking-widest text-[color:var(--muted-foreground)] mt-1">
                    ₹{unitPrice} per soap
                  </div>
                </div>
              </div>

              {/* Quantity Selector */}
              <div className="mt-6 flex flex-col gap-3">
                <div className="flex flex-wrap items-center gap-4">
                  <label
                    htmlFor="custom-quantity"
                    className="text-xs uppercase tracking-[0.2em] text-[color:var(--muted-foreground)] font-medium"
                  >
                    Quantity (Min. {CUSTOM_MIN_QUANTITY})
                  </label>
                  <div className="flex items-center gap-2 border border-[color:var(--border)] rounded-full px-3 py-1.5 w-fit bg-[color:var(--background)]">
                    <button
                      type="button"
                      onClick={() => handleQuantityChange(quantity - 1)}
                      className="text-[color:var(--muted-foreground)] hover:text-[color:var(--foreground)] disabled:opacity-40 transition-colors p-1.5"
                      disabled={quantity <= CUSTOM_MIN_QUANTITY}
                      aria-label="Decrease quantity"
                    >
                      <Minus size={14} />
                    </button>
                    <input
                      id="custom-quantity"
                      type="number"
                      min={CUSTOM_MIN_QUANTITY}
                      step={1}
                      value={quantityInput}
                      onChange={(e) => handleQuantityInput(e.target.value)}
                      onBlur={() => {
                        const parsed = Number(quantityInput);
                        if (!Number.isInteger(parsed) || parsed < CUSTOM_MIN_QUANTITY) {
                          handleQuantityChange(CUSTOM_MIN_QUANTITY);
                        }
                      }}
                      className="w-14 text-center bg-transparent text-sm font-medium text-[color:var(--foreground)] focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                      aria-describedby="quantity-hint"
                    />
                    <button
                      type="button"
                      onClick={() => handleQuantityChange(quantity + 1)}
                      className="text-[color:var(--muted-foreground)] hover:text-[color:var(--foreground)] transition-colors p-1.5"
                      aria-label="Increase quantity"
                    >
                      <Plus size={14} />
                    </button>
                  </div>
                </div>

                {quantityError && (
                  <p role="alert" className="text-xs text-red-500 font-medium">
                    {quantityError}
                  </p>
                )}

                <div
                  id="quantity-hint"
                  className="text-xs text-[color:var(--muted-foreground)] bg-[color:var(--gold)]/5 border border-[color:var(--gold)]/20 rounded-xl p-3.5 flex items-start gap-2.5 leading-relaxed"
                >
                  <Info size={14} className="text-[color:var(--gold)] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-[color:var(--foreground)] font-medium">
                      Estimated Breakdown: ₹{CUSTOM_BASE_PRICE} base
                      {estimate.addonTotal > 0 ? ` + ₹${estimate.addonTotal} selected upgrades` : ""}{" "}
                      = ₹{unitPrice}/soap × {displayQty} soaps ={" "}
                      <span className="text-[color:var(--gold)] font-semibold">
                        ₹{new Intl.NumberFormat("en-IN").format(displayTotal)}
                      </span>
                    </p>
                    <p className="mt-1">
                      Final quotation is confirmed with you based on ingredients, design, fragrance,
                      and packaging requirements before production begins.
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-8 hidden md:flex flex-col md:flex-row flex-wrap gap-3 w-full md:w-auto">
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={handleSaveDesign}
                  className="btn-ghost-lux w-full md:w-auto justify-center"
                >
                  {saved ? (
                    <span className="inline-flex items-center gap-1.5">
                      Saved <Heart size={13} className="fill-current" />
                    </span>
                  ) : isSaving ? (
                    "Saving..."
                  ) : (
                    "Save design"
                  )}
                </button>

                <button
                  type="button"
                  disabled={isAdding || !!quantityError}
                  onClick={handleAddToBag}
                  className="btn-lux w-full md:w-auto justify-center disabled:opacity-50"
                >
                  {added ? (
                    <span className="inline-flex items-center gap-1.5">
                      Added <Check size={13} />
                    </span>
                  ) : isAdding ? (
                    "Adding..."
                  ) : (
                    "Add to bag"
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Controls */}
          <div className="space-y-10 md:space-y-12 pb-32 md:pb-24">
            <Section title="Target Skin Type">
              <Chips
                options={[...SKIN_TYPES]}
                value={skinType}
                onChange={setSkinType}
                priceMap={SKIN_TYPE_PRICES}
              />
            </Section>

            <Section title="Core Natural Flavour / Active">
              <Chips
                options={[...CORE_ACTIVES]}
                value={coreActive}
                onChange={setCoreActive}
                priceMap={CORE_ACTIVE_PRICES}
              />
            </Section>

            <Section title="Fragrance / Essential Oils">
              <Chips
                options={[...FRAGRANCES]}
                value={fragrance}
                onChange={setFragrance}
                priceMap={FRAGRANCE_PRICES}
              />
            </Section>

            {/* How Final Quote Works */}
            <div className="surface-glass rounded-2xl p-6 border border-[color:var(--border)]">
              <div className="text-eyebrow text-[color:var(--gold)] mb-3">
                Quotation & Confirmation Process
              </div>
              <ol className="space-y-2.5 text-sm text-[color:var(--muted-foreground)] list-decimal pl-5 leading-relaxed">
                <li>Select your preferred skin type, core active, fragrance, and quantity (minimum 10 soaps).</li>
                <li>Review your estimated starting total (starting at ₹140 per soap / ₹1,400 minimum).</li>
                <li>Save your design or add it to your bag to submit your custom order request.</li>
                <li>Our team reviews your formulation and confirms the final quote and timeline before crafting.</li>
              </ol>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile Sticky Bottom Bar */}
      <div className="fixed bottom-0 left-0 right-0 z-50 flex md:hidden items-center justify-between bg-[color:var(--background)]/90 backdrop-blur-2xl border-t border-[color:var(--border)] px-6 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-[0_-10px_40px_rgba(0,0,0,0.05)]">
        <div className="flex flex-col">
          <span className="text-[10px] text-[color:var(--muted-foreground)] uppercase tracking-[0.2em] mb-0.5">
            Est. Total ({displayQty})
          </span>
          <span className="text-display text-xl">
            ₹{new Intl.NumberFormat("en-IN").format(displayTotal)}
          </span>
        </div>
        <button
          type="button"
          disabled={isAdding || !!quantityError}
          onClick={handleAddToBag}
          className="btn-lux w-[170px] justify-center shadow-lg disabled:opacity-50"
        >
          {added ? (
            <span className="inline-flex items-center gap-1.5">
              Added <Check size={14} />
            </span>
          ) : isAdding ? (
            "Adding..."
          ) : (
            "Add to bag"
          )}
        </button>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <Reveal preset="label" className="text-eyebrow mb-6 text-[color:var(--gold)]">
        {title}
      </Reveal>
      {children}
    </div>
  );
}

function Chips({
  options,
  value,
  onChange,
  priceMap,
}: {
  options: string[];
  value: string;
  onChange: (v: string) => void;
  priceMap?: Record<string, number>;
}) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 md:gap-4">
      {options.map((o) => {
        const addon = priceMap?.[o] ?? 0;
        const selected = value === o;
        return (
          <button
            type="button"
            key={o}
            onClick={() => onChange(o)}
            data-lux-hover
            aria-pressed={selected}
            className={`flex items-center justify-between gap-3 rounded-2xl md:rounded-xl border p-4 md:p-5 text-left text-sm font-medium transition-all duration-300 shadow-sm md:shadow-none ${
              selected
                ? "border-[color:var(--gold)] bg-[color:var(--gold)]/5 text-[color:var(--foreground)] ring-1 ring-[color:var(--gold)]/20 md:ring-0"
                : "border-[color:var(--border)] text-[color:var(--muted-foreground)] hover:border-[color:var(--gold)]/50 bg-[color:var(--background)]"
            }`}
          >
            <span className="flex flex-col">
              <span>{o}</span>
              <span className="text-[11px] font-normal text-[color:var(--muted-foreground)] mt-0.5">
                {addon > 0 ? `+₹${addon} / soap` : "Included in base"}
              </span>
            </span>
            <span
              className={`w-2.5 h-2.5 rounded-full shrink-0 transition-all ${
                selected ? "bg-[color:var(--gold)] scale-100" : "bg-[color:var(--border)]/50 scale-75"
              }`}
            />
          </button>
        );
      })}
    </div>
  );
}
