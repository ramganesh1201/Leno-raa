import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { AmbiencePreset, ThemeKey } from "./catalog";
import { CUSTOM_MIN_QUANTITY, calculateCustomUnitPrice } from "./customization";

export interface CustomDesign {
  id: string;
  name: string;
  shape?: string;
  color?: string;
  ingredients?: string[];
  fragrance?: string;
  texture?: string;
  packaging?: string;
  engraving?: string;
  ribbon?: string;
  giftBox?: boolean;
  skin_type?: string;
  core_active?: string;
  estimated_price?: number;
  createdAt: number;
}

interface CartItem {
  slug: string;
  quantity: number;
  customId?: string;
}

interface ShopState {
  cart: CartItem[];
  wishlist: string[];
  recentlyViewed: string[];
  savedDesigns: CustomDesign[];
  addToCart: (slug: string, quantity?: number) => void;
  addCustomToCart: (design: CustomDesign, quantity?: number) => void;
  removeFromCart: (slug: string) => void;
  setQuantity: (slug: string, q: number) => void;
  toggleWishlist: (slug: string) => void;
  markRecentlyViewed: (slug: string) => void;
  saveDesign: (d: CustomDesign) => void;
  deleteDesign: (id: string) => void;
  clearCart: () => void;
  clearAll: () => void;
}

export const useShop = create<ShopState>()(
  persist(
    (set) => ({
      cart: [],
      wishlist: [],
      recentlyViewed: [],
      savedDesigns: [],
      addToCart: (slug, quantity = 1) =>
        set((s) => {
          const safeQty = Math.max(1, Math.floor(quantity || 1));
          const existing = s.cart.find((i) => i.slug === slug && !i.customId);
          if (existing)
            return {
              cart: s.cart.map((i) =>
                i.slug === slug && !i.customId ? { ...i, quantity: i.quantity + safeQty } : i,
              ),
            };
          return { cart: [...s.cart, { slug, quantity: safeQty }] };
        }),
      addCustomToCart: (design, quantity = CUSTOM_MIN_QUANTITY) =>
        set((s) => {
          const safeQty = Math.max(CUSTOM_MIN_QUANTITY, Math.floor(quantity || CUSTOM_MIN_QUANTITY));
          const customSlug = `custom-${design.id}`;
          const existing = s.cart.find((i) => i.slug === customSlug);
          const normalizedDesign: CustomDesign = {
            ...design,
            estimated_price:
              design.estimated_price ??
              calculateCustomUnitPrice({
                skinType: design.skin_type,
                coreActive: design.core_active,
                fragrance: design.fragrance,
              }),
          };
          const savedDesigns = s.savedDesigns.some((d) => d.id === design.id)
            ? s.savedDesigns.map((d) => (d.id === design.id ? normalizedDesign : d))
            : [normalizedDesign, ...s.savedDesigns].slice(0, 30);

          if (existing) {
            return {
              savedDesigns,
              cart: s.cart.map((i) =>
                i.slug === customSlug ? { ...i, quantity: Math.max(CUSTOM_MIN_QUANTITY, i.quantity + safeQty) } : i,
              ),
            };
          }
          return {
            savedDesigns,
            cart: [...s.cart, { slug: customSlug, quantity: safeQty, customId: design.id }],
          };
        }),
      removeFromCart: (slug) => set((s) => ({ cart: s.cart.filter((i) => i.slug !== slug) })),
      setQuantity: (slug, q) =>
        set((s) => ({
          cart:
            q <= 0
              ? s.cart.filter((i) => i.slug !== slug)
              : s.cart.map((i) => (i.slug === slug ? { ...i, quantity: q } : i)),
        })),
      toggleWishlist: (slug) =>
        set((s) => ({
          wishlist: s.wishlist.includes(slug)
            ? s.wishlist.filter((w) => w !== slug)
            : [...s.wishlist, slug],
        })),
      markRecentlyViewed: (slug) =>
        set((s) => ({
          recentlyViewed: [slug, ...s.recentlyViewed.filter((x) => x !== slug)].slice(0, 12),
        })),
      saveDesign: (d) => set((s) => ({ savedDesigns: [d, ...s.savedDesigns].slice(0, 30) })),
      deleteDesign: (id) =>
        set((s) => ({ savedDesigns: s.savedDesigns.filter((d) => d.id !== id) })),
      clearCart: () => set({ cart: [] }),
      clearAll: () => set({ cart: [], wishlist: [], recentlyViewed: [], savedDesigns: [] }),
    }),
    { name: "lenoraa-shop" },
  ),
);

/* Local-only account (no backend). Persisted so the UI feels real. */
export interface LocalAccount {
  email: string;
  name: string;
  createdAt: number;
}

interface AccountState {
  account: LocalAccount | null;
  signIn: (email: string, name?: string) => void;
  signOut: () => void;
}

export const useAccount = create<AccountState>()(
  persist(
    (set) => ({
      account: null,
      signIn: (email, name) =>
        set({
          account: {
            email,
            name: name || email.split("@")[0],
            createdAt: Date.now(),
          },
        }),
      signOut: () => set({ account: null }),
    }),
    { name: "lenoraa-account" },
  ),
);

/* Global environment / world theme */
export interface WorldTheme {
  key: ThemeKey | "default";
  ambience: AmbiencePreset;
}

interface ThemeState {
  theme: ThemeKey | "default";
  ambience: AmbiencePreset;
  setTheme: (t: ThemeKey | "default", ambience?: AmbiencePreset) => void;
}

const defaultAmbience: Record<ThemeKey | "default", AmbiencePreset> = {
  default: "goldDust",
  radiance: "goldDust",
  calm: "mist",
  nourish: "cream",
  relax: "petals",
  herbal: "leaves",
  oils: "goldDust",
};

export const useTheme = create<ThemeState>((set) => ({
  theme: "default",
  ambience: "goldDust",
  setTheme: (theme, ambience) => set({ theme, ambience: ambience ?? defaultAmbience[theme] }),
}));
