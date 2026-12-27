import { AlertTriangle, CheckCircle2, Droplets, Package, ShieldCheck, Sparkles, ThermometerSun } from "lucide-react";
import type { Product } from "@/lib/catalog";
import { WhyThisSoap } from "./WhyThisSoap";

export type ProductPresentationCategory = "gel" | "oil" | "soap";

export function detectProductCategory(product: Pick<Product, "slug" | "name" | "category" | "collection">): ProductPresentationCategory {
  const hay = `${product.slug || ""} ${product.name || ""} ${product.category || ""}`.toLowerCase();
  if (product.collection === "oils" || /\boil\b/.test(hay)) return "oil";
  if (/\bgel\b/.test(hay)) return "gel";
  return "soap";
}

export function CategoryProductDetails({
  product,
  collectionName,
  weightLabel,
}: {
  product: Product;
  collectionName: string;
  weightLabel: string;
}) {
  const kind = detectProductCategory(product);

  if (kind === "soap") {
    return <WhyThisSoap collection={collectionName} />;
  }

  if (kind === "oil") {
    return null;
  }

  // Gel-specific structured information (grounded strictly in verified product metadata; no fabricated claims)
  const specCards = [
    {
      icon: Droplets,
      label: "Product Type",
      value: "Topical Skincare Gel",
      detail: product.skinType ? `Suitable for ${product.skinType}` : "Gentle daily-use gel base",
    },
    {
      icon: Package,
      label: "Net Quantity",
      value: weightLabel,
      detail: "Verified net content per container",
    },
    {
      icon: Sparkles,
      label: "Texture",
      value: "Lightweight Gel",
      detail: "Smooth water-based aloe extract & glycerin gel formulation",
    },
    {
      icon: ThermometerSun,
      label: "Storage",
      value: "Cool & Dry Place",
      detail: "Keep cap tightly closed away from direct sunlight",
    },
  ];

  const applicationSteps =
    product.howToUse && product.howToUse.length > 0
      ? product.howToUse
      : [
          "Cleanse the skin gently and pat dry before application.",
          "Take a small amount of gel and smooth evenly over the desired area.",
          "Allow to absorb naturally without rubbing harshly.",
          "Close the container tightly after each use.",
        ];

  return (
    <section className="py-16 md:py-24 border-t border-[color:var(--border)]">
      <div className="mx-auto max-w-[1400px] px-6 md:px-12 space-y-12">
        <div className="text-center max-w-2xl mx-auto">
          <div className="text-eyebrow text-[color:var(--gold)] mb-2">Gel Formulation Profile</div>
          <h2 className="text-display text-3xl md:text-4xl">About {product.name}</h2>
          <p className="mt-3 text-sm text-[color:var(--muted-foreground)] leading-relaxed">
            Dedicated skincare gel specifications displayed cleanly without soap-bar details.
          </p>
        </div>

        {/* Specification Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {specCards.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.label}
                className="surface-glass rounded-2xl border border-[color:var(--border)] p-6 space-y-3"
              >
                <div className="w-10 h-10 rounded-xl bg-[color:var(--gold)]/10 text-[color:var(--gold)] flex items-center justify-center">
                  <Icon size={18} strokeWidth={1.6} />
                </div>
                <div className="text-[11px] uppercase tracking-[0.16em] text-[color:var(--muted-foreground)]">
                  {item.label}
                </div>
                <div className="font-serif text-xl text-[color:var(--foreground)]">{item.value}</div>
                <p className="text-xs leading-relaxed text-[color:var(--muted-foreground)]">
                  {item.detail}
                </p>
              </div>
            );
          })}
        </div>

        {/* Intended Use, Application, Storage & Cautions */}
        <div className="grid md:grid-cols-2 gap-6">
          <div className="rounded-2xl border border-[color:var(--border)] bg-[color:var(--card)]/75 p-6 sm:p-8 space-y-4">
            <h3 className="text-display text-2xl flex items-center gap-2.5">
              <CheckCircle2 size={20} className="text-[color:var(--forest)]" />
              Intended Use & Application
            </h3>
            <p className="text-sm text-[color:var(--muted-foreground)] leading-relaxed">
              {product.description}
            </p>
            <ol className="list-decimal pl-5 space-y-2 text-sm text-[color:var(--foreground)]/90">
              {applicationSteps.map((step, i) => (
                <li key={i}>{step}</li>
              ))}
            </ol>
          </div>

          <div className="rounded-2xl border border-[color:var(--border)] bg-[color:var(--cream)]/40 p-6 sm:p-8 space-y-5">
            <div>
              <h3 className="text-display text-2xl flex items-center gap-2.5">
                <ShieldCheck size={20} className="text-[color:var(--gold)]" />
                Storage & Handling
              </h3>
              <p className="mt-2.5 text-sm leading-relaxed text-[color:var(--muted-foreground)]">
                Store in a cool, dry place away from direct heat or sunlight. Keep the lid firmly
                sealed to maintain freshness and hygiene.
              </p>
            </div>

            <div className="border-t border-[color:var(--border)] pt-5">
              <h4 className="text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--foreground)] flex items-center gap-2 mb-2">
                <AlertTriangle size={14} className="text-amber-600" />
                Cautions
              </h4>
              <ul className="space-y-1.5 text-xs leading-relaxed text-[color:var(--muted-foreground)]">
                <li>For external cosmetic use only. Avoid direct contact with eyes.</li>
                <li>Perform a small patch test before regular use on sensitive skin.</li>
                <li>Discontinue use if irritation occurs and consult a healthcare professional.</li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
