/**
 * Centralized Lenoraa Shipping Policy:
 * - Subtotal below ₹1,000 (and > ₹0) → ₹70 shipping charge
 * - Subtotal of ₹1,000 or above → FREE shipping (₹0)
 * - Empty cart (subtotal <= 0) → ₹0
 *
 * When a discount/coupon applies, qualifying subtotal is:
 *   Math.max(0, subtotal - discount)
 * This single rule is used across cart, checkout, order creation,
 * invoices, and admin displays so customer and backend always match.
 */

export const SHIPPING_FEE = 70;
export const FREE_SHIPPING_THRESHOLD = 1000;

export function getQualifyingSubtotal(subtotal: number, discount: number = 0): number {
  const safeSubtotal = Number.isFinite(subtotal) ? Math.max(0, subtotal) : 0;
  const safeDiscount = Number.isFinite(discount) ? Math.max(0, discount) : 0;
  return Math.max(0, safeSubtotal - safeDiscount);
}

export function calculateDeliveryFee(subtotal: number, discount: number = 0): number {
  const qualifyingSubtotal = getQualifyingSubtotal(subtotal, discount);
  if (qualifyingSubtotal <= 0) {
    return 0;
  }
  if (qualifyingSubtotal >= FREE_SHIPPING_THRESHOLD) {
    return 0;
  }
  return SHIPPING_FEE;
}

export function getAmountForFreeShipping(subtotal: number, discount: number = 0): number {
  const qualifyingSubtotal = getQualifyingSubtotal(subtotal, discount);
  if (qualifyingSubtotal >= FREE_SHIPPING_THRESHOLD) {
    return 0;
  }
  return Math.ceil(FREE_SHIPPING_THRESHOLD - qualifyingSubtotal);
}

export function hasUnlockedFreeShipping(subtotal: number, discount: number = 0): boolean {
  return getQualifyingSubtotal(subtotal, discount) >= FREE_SHIPPING_THRESHOLD;
}

export function getShippingMessage(subtotal: number, discount: number = 0): string {
  const qualifyingSubtotal = getQualifyingSubtotal(subtotal, discount);
  if (qualifyingSubtotal <= 0) {
    return `Free shipping on orders of ₹${new Intl.NumberFormat("en-IN").format(FREE_SHIPPING_THRESHOLD)} or above.`;
  }
  if (qualifyingSubtotal >= FREE_SHIPPING_THRESHOLD) {
    return "Congratulations! You unlocked FREE SHIPPING.";
  }
  const remaining = Math.ceil(FREE_SHIPPING_THRESHOLD - qualifyingSubtotal);
  return `Add products worth ₹${new Intl.NumberFormat("en-IN").format(remaining)} more to unlock FREE SHIPPING!`;
}

export function formatShippingCost(shippingCost: number): string {
  if (!shippingCost || shippingCost <= 0) {
    return "FREE";
  }
  return `₹${new Intl.NumberFormat("en-IN").format(shippingCost)}`;
}

export function calculateOrderTotals(
  subtotal: number,
  options?: { tax?: number; discount?: number },
): {
  subtotal: number;
  discount: number;
  qualifyingSubtotal: number;
  shipping_cost: number;
  tax: number;
  total: number;
} {
  const safeSubtotal = Number.isFinite(subtotal) ? Math.max(0, Math.round(subtotal)) : 0;
  const rawDiscount = options?.discount ?? 0;
  const safeDiscount = Number.isFinite(rawDiscount)
    ? Math.min(safeSubtotal, Math.max(0, Math.round(rawDiscount)))
    : 0;
  const rawTax = options?.tax ?? 0;
  const safeTax = Number.isFinite(rawTax) ? Math.max(0, Math.round(rawTax)) : 0;
  const qualifyingSubtotal = getQualifyingSubtotal(safeSubtotal, safeDiscount);
  const shipping_cost = calculateDeliveryFee(safeSubtotal, safeDiscount);
  const total = Math.max(0, qualifyingSubtotal + shipping_cost + safeTax);

  return {
    subtotal: safeSubtotal,
    discount: safeDiscount,
    qualifyingSubtotal,
    shipping_cost,
    tax: safeTax,
    total,
  };
}
