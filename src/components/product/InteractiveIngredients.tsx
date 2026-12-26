import { motion } from "framer-motion";
import { Leaf, Droplets, Flower2, Sparkles } from "lucide-react";

interface InteractiveIngredientsProps {
  ingredients: string[];
  emptyMessage?: string;
}

const INGREDIENT_INFO: Record<string, { desc: string; kind: "flower" | "oil" | "herb" | "base" }> = {
  // Rose Petals Soap ingredients (grounded, non-medical)
  "Rose Petals": {
    desc: "Natural dried petals incorporated into the pink layered handmade bar.",
    kind: "flower",
  },
  "Sangu Poo": {
    desc: "Traditional butterfly pea flower botanical included in the layered formulation.",
    kind: "flower",
  },
  Carrot: {
    desc: "Natural plant botanical blended into the cold-process soap recipe.",
    kind: "herb",
  },
  "Almond Oil": {
    desc: "Plant-derived carrier oil commonly used in gentle handmade bar soaps.",
    kind: "oil",
  },
  "Shea Butter": {
    desc: "Rich botanical butter that contributes a creamy feel and conditioning lather.",
    kind: "base",
  },
  "Lavender Oil": {
    desc: "Essential oil lending a soft, calming floral aroma to the bar.",
    kind: "flower",
  },
  "Cedarwood Oil": {
    desc: "Warm woody essential oil that rounds out the botanical fragrance blend.",
    kind: "oil",
  },
  "Sodium Hydroxide": {
    desc: "Essential saponifying agent used in traditional cold-process soap making.",
    kind: "base",
  },
  Water: {
    desc: "Purified water used to dissolve the saponifying base during batch preparation.",
    kind: "oil",
  },
  "Palm Oil": {
    desc: "Contributes bar structure and stable lather in cold-process soap formulations.",
    kind: "oil",
  },

  // Suvarna Glow Oil ingredients (grounded, non-medical)
  "Sesame Oil": {
    desc: "Traditional Ayurvedic oil base widely used in herbal body and skincare oils.",
    kind: "oil",
  },
  "Coconut Oil": {
    desc: "Versatile plant oil used in both traditional skincare oils and rich-lathering soaps.",
    kind: "oil",
  },
  Lodhra: {
    desc: "Classical Ayurvedic bark botanical included in traditional herbal oil infusions.",
    kind: "herb",
  },
  Usira: {
    desc: "Aromatic vetiver root valued in traditional formulations for its earthy scent.",
    kind: "herb",
  },
  Liquorice: {
    desc: "Traditional botanical root (Yashtimadhu) featured in classic herbal oil recipes.",
    kind: "herb",
  },
  Haritaki: {
    desc: "One of the three classical Triphala fruits used in traditional Ayurvedic preparations.",
    kind: "herb",
  },
  Vibhitaki: {
    desc: "Botanical fruit forming part of the traditional Triphala herbal trio.",
    kind: "herb",
  },
  Amalaki: {
    desc: "Indian gooseberry fruit completing the traditional Triphala herbal blend.",
    kind: "herb",
  },
  Manjistha: {
    desc: "Traditional Ayurvedic root botanical prized in classic herbal oil formulations.",
    kind: "herb",
  },
  Dadima: {
    desc: "Pomegranate botanical included in classical herbal oil infusions.",
    kind: "flower",
  },
  Draksha: {
    desc: "Grape botanical traditionally incorporated into nourishing herbal oil blends.",
    kind: "herb",
  },
  "Cow Milk": {
    desc: "Traditional dairy component used during classic herbal oil preparation.",
    kind: "base",
  },
  "Buffalo Milk": {
    desc: "Rich dairy component used alongside cow milk in the traditional oil base.",
    kind: "base",
  },

  // Existing soaps ingredients
  "Sweet Orange Oil": { desc: "Essential oil offering a bright, fresh citrus aroma.", kind: "oil" },
  "Vitamin C": { desc: "Common skincare antioxidant used in radiant daily blends.", kind: "herb" },
  "Cocoa Butter": { desc: "Plant butter providing creamy texture and conditioning feel.", kind: "base" },
  "Tomato Pulp": { desc: "Botanical fruit extract incorporated in small-batch soap bars.", kind: "herb" },
  Lycopene: { desc: "Naturally occurring plant pigment found in tomatoes.", kind: "herb" },
  "Rice Bran Oil": { desc: "Lightweight plant oil valued for a mild, smooth bar feel.", kind: "oil" },
  "Manjistha Root": { desc: "Traditional Ayurvedic root used in classic herbal soaps.", kind: "herb" },
  Turmeric: { desc: "Warm golden spice botanical long used in traditional skincare.", kind: "herb" },
  Sandalwood: { desc: "Classic woody botanical prized for its calm, earthy aroma.", kind: "herb" },
  "Fresh Aloe Gel": { desc: "Cool botanical gel blended into gentle cleansing bars.", kind: "herb" },
  "Cucumber Extract": { desc: "Crisp plant extract offering a fresh sensory feel.", kind: "herb" },
  Glycerin: { desc: "Naturally retained during cold-process soap crafting.", kind: "base" },
  "Olive Oil": { desc: "Classic plant oil known for a gentle, conditioning lather.", kind: "oil" },
  "Sandalwood Powder": { desc: "Fine botanical powder adding subtle texture and aroma.", kind: "herb" },
  "Rose Water": { desc: "Gentle floral distillate with a delicate botanical aroma.", kind: "flower" },
  "Kaolin Clay": { desc: "Fine mineral clay commonly included in cleansing bars.", kind: "base" },
  "Menthol Crystals": { desc: "Provides a crisp, cooling aroma and refreshing wash feel.", kind: "herb" },
  "Peppermint Oil": { desc: "Cooling essential oil with a fresh mint scent.", kind: "oil" },
  Honey: { desc: "Traditional humectant ingredient used in handcrafted soaps.", kind: "base" },
  "Sunflower Oil": { desc: "Light plant oil supporting a balanced bar formula.", kind: "oil" },
  "Lavender Essential Oil": { desc: "Essential oil lending a serene, floral aroma.", kind: "flower" },
  "Dried Lavender": { desc: "Botanical buds added for gentle visual and aromatic appeal.", kind: "flower" },
  Neem: { desc: "Traditional herbal leaf long featured in Indian bath rituals.", kind: "herb" },
  Tulsi: { desc: "Aromatic sacred basil leaf used in herbal formulations.", kind: "herb" },
};

function IngredientIcon({ kind }: { kind: "flower" | "oil" | "herb" | "base" }) {
  const Icon =
    kind === "flower" ? Flower2 : kind === "oil" ? Droplets : kind === "base" ? Sparkles : Leaf;
  return <Icon className="h-4 w-4 text-[color:var(--gold)]" strokeWidth={1.5} />;
}

export function InteractiveIngredients({
  ingredients,
  emptyMessage = "Verified ingredient details will be added via the Admin dashboard.",
}: InteractiveIngredientsProps) {
  if (!ingredients || ingredients.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-[color:var(--border)] bg-[color:var(--muted)]/20 p-6 text-sm text-[color:var(--muted-foreground)]">
        {emptyMessage}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 md:gap-4">
      {ingredients.map((name, idx) => {
        const info = INGREDIENT_INFO[name] || {
          desc: "Botanical ingredient included in this Leno-Raa formulation.",
          kind: "herb" as const,
        };
        return (
          <motion.div
            key={`${name}-${idx}`}
            initial={{ opacity: 0, y: 10 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-20px" }}
            transition={{ duration: 0.35, delay: Math.min(idx * 0.03, 0.25) }}
            className="group rounded-2xl border border-[color:var(--border)] bg-[color:var(--card)]/70 p-4 shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-[color:var(--gold)]/40 hover:shadow-md"
          >
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-full bg-[color:var(--gold)]/10 border border-[color:var(--gold)]/20 flex items-center justify-center shrink-0">
                <IngredientIcon kind={info.kind} />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-medium text-[color:var(--foreground)] leading-snug">
                  {name}
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[color:var(--muted-foreground)]">
                  {info.desc}
                </p>
              </div>
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}
