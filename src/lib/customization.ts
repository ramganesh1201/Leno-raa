/**
 * Centralized Custom Soap Order Business Rules & Pricing
 * - Minimum order quantity: 10 soaps
 * - Starting price: ₹140 per soap (minimum starting order value: ₹1,400)
 * - Existing add-on customization charges are preserved and added on top
 *   of the ₹140 starting base price.
 */

export const CUSTOM_MIN_QUANTITY = 10;
export const CUSTOM_BASE_PRICE = 140;
export const CUSTOM_MIN_ORDER_VALUE = CUSTOM_MIN_QUANTITY * CUSTOM_BASE_PRICE; // ₹1,400

export const CUSTOM_INTRO_MESSAGE =
  "Create your own personalized handmade soaps! Custom orders start at ₹140 per soap, with a minimum order of 10 soaps.";

export const SKIN_TYPES = ["Oily Skin", "Dry Skin", "Normal / Combination / Sensitive"] as const;
export const CORE_ACTIVES = [
  "Charcoal",
  "Orange",
  "Manjistha with Sandalwood",
  "Rose",
  "Menthol",
] as const;
export const FRAGRANCES = [
  "Lavender",
  "Sandalwood",
  "Rose",
  "Orange Citrus",
  "Fragrance Free",
] as const;

export const SKIN_TYPE_PRICES: Record<string, number> = {
  "Oily Skin": 5,
  "Dry Skin": 5,
  "Normal / Combination / Sensitive": 0,
};

export const CORE_ACTIVE_PRICES: Record<string, number> = {
  Charcoal: 10,
  Orange: 5,
  "Manjistha with Sandalwood": 15,
  Rose: 15,
  Menthol: 5,
};

export const FRAGRANCE_PRICES: Record<string, number> = {
  Lavender: 10,
  Sandalwood: 15,
  Rose: 10,
  "Orange Citrus": 5,
  "Fragrance Free": 0,
};

export function validateCustomOrderQuantity(quantity: number): {
  valid: boolean;
  error?: string;
  normalized: number;
} {
  if (!Number.isFinite(quantity) || !Number.isInteger(quantity)) {
    return {
      valid: false,
      error: `Please enter a whole number of at least ${CUSTOM_MIN_QUANTITY} soaps.`,
      normalized: CUSTOM_MIN_QUANTITY,
    };
  }
  if (quantity < CUSTOM_MIN_QUANTITY) {
    return {
      valid: false,
      error: `Custom soap orders require a minimum quantity of ${CUSTOM_MIN_QUANTITY} soaps.`,
      normalized: CUSTOM_MIN_QUANTITY,
    };
  }
  return { valid: true, normalized: quantity };
}

export function calculateCustomUnitPrice(options: {
  skinType?: string | null;
  coreActive?: string | null;
  fragrance?: string | null;
}): number {
  const skinAddon = options.skinType ? (SKIN_TYPE_PRICES[options.skinType] ?? 0) : 0;
  const activeAddon = options.coreActive ? (CORE_ACTIVE_PRICES[options.coreActive] ?? 0) : 0;
  const fragranceAddon = options.fragrance ? (FRAGRANCE_PRICES[options.fragrance] ?? 0) : 0;
  return CUSTOM_BASE_PRICE + skinAddon + activeAddon + fragranceAddon;
}

export function calculateCustomOrderEstimate(options: {
  skinType?: string | null;
  coreActive?: string | null;
  fragrance?: string | null;
  quantity: number;
}) {
  const unitPrice = calculateCustomUnitPrice(options);
  const validation = validateCustomOrderQuantity(options.quantity);
  const effectiveQuantity = validation.valid ? options.quantity : CUSTOM_MIN_QUANTITY;
  return {
    basePrice: CUSTOM_BASE_PRICE,
    minQuantity: CUSTOM_MIN_QUANTITY,
    minOrderValue: CUSTOM_MIN_ORDER_VALUE,
    unitPrice,
    addonTotal: unitPrice - CUSTOM_BASE_PRICE,
    quantity: effectiveQuantity,
    totalPrice: unitPrice * effectiveQuantity,
    isValidQuantity: validation.valid,
    error: validation.error,
  };
}
