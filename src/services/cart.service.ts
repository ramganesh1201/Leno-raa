import { supabase } from "@/lib/supabase";
import { productService } from "@/services/product.service";
import { AsyncLock } from "@/lib/asyncLock";
import { isRemovedProduct } from "@/lib/catalog";
import { CUSTOM_MIN_QUANTITY, validateCustomOrderQuantity } from "@/lib/customization";

const cartLock = new AsyncLock();
export interface CartItemType {
  id: string;
  user_id: string;
  product_id: string;
  quantity: number;
  selected_variant?: string;
  customization_id?: string;
  created_at: string;
  updated_at: string;
  product?: any; // joined product data
  customization?: any; // joined custom soap data
}

export const cartService = {
  async getCart() {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return [];

    const { data, error } = await supabase
      .from("cart_items")
      .select(
        `
        *,
        product:products (*),
        customization:soap_customizations (*)
      `,
      )
      .eq("user_id", user.id)
      .order("created_at", { ascending: true });

    if (error) throw error;
    return (data as CartItemType[]).filter((item) => !isRemovedProduct(item.product));
  },

  async addToCart(
    productId: string | null,
    quantity: number = 1,
    customizationId: string | null = null,
  ) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error("User must be logged in to add to cart");

    let availableProductStock: number | null = null;
    if (productId) {
      const { data: productRow, error: prodError } = await supabase
        .from("products")
        .select("id, name, slug, status, price, stock")
        .eq("id", productId)
        .maybeSingle();

      if (prodError || !productRow || isRemovedProduct(productRow)) {
        throw new Error("This product is no longer available for purchase.");
      }

      if (!productRow.price || Number(productRow.price) <= 0) {
        throw new Error("This product is coming soon and its price is not configured yet.");
      }

      const realStock = typeof productRow.stock === "number" ? productRow.stock : 0;
      if (realStock <= 0) {
        throw new Error("This product is currently out of stock.");
      }
      availableProductStock = realStock;
    }

    if (customizationId && !productId) {
      const validation = validateCustomOrderQuantity(quantity);
      if (!validation.valid) {
        throw new Error(validation.error || `Minimum order quantity is ${CUSTOM_MIN_QUANTITY} soaps.`);
      }
    }

    const release = await cartLock.acquire();
    try {
      // Check if item already exists
      let query = supabase.from("cart_items").select("id, quantity").eq("user_id", user.id);

      if (productId) {
        query = query.eq("product_id", productId).is("customization_id", null);
      } else if (customizationId) {
        query = query.eq("customization_id", customizationId).is("product_id", null);
      }

      const { data: existing, error: fetchError } = await query.maybeSingle();

      if (fetchError && fetchError.code !== "PGRST116") throw fetchError;

      if (existing) {
        const nextQty = existing.quantity + (quantity || 1);
        if (availableProductStock !== null && nextQty > availableProductStock) {
          throw new Error(`Only ${availableProductStock} unit(s) available in stock.`);
        }
        const { error } = await supabase
          .from("cart_items")
          .update({ quantity: nextQty })
          .eq("id", existing.id);

        if (error) {
          console.error("Supabase Error updating cart:", error);
          throw error;
        }
      } else {
        const { data, error } = await supabase
          .from("cart_items")
          .insert({
            user_id: user.id,
            product_id: productId || null,
            customization_id: customizationId || null,
            quantity,
          })
          .select()
          .single();

        if (error) {
          if (error.code === "23505") {
            // Fallback just in case another tab fired a request
            const { data: recheck } = await query.maybeSingle();
            if (recheck) {
              const { error: updateError } = await supabase
                .from("cart_items")
                .update({ quantity: recheck.quantity + (quantity || 1) })
                .eq("id", recheck.id);
              if (updateError) throw updateError;
              return;
            }
          }
          console.error("Supabase Error inserting to cart:", {
            code: error.code,
            message: error.message,
            details: error.details,
            hint: error.hint,
          });
          throw error;
        }

        let productName = "Custom Soap";
        if (productId) {
          const prod = await productService.getProductById(productId);
          productName = prod?.name || "Soap";
        }
        await supabase.from("notifications").insert({
          user_id: user.id,
          title: "Added to Bag",
          message: `Added ${productName} to your bag.`,
        });

        return data;
      }
    } finally {
      release();
    }
  },

  async updateQuantity(cartItemId: string, quantity: number) {
    if (quantity <= 0) {
      return this.removeFromCart(cartItemId);
    }

    const { data: existingItem } = await supabase
      .from("cart_items")
      .select("product_id, customization_id")
      .eq("id", cartItemId)
      .maybeSingle();

    if (existingItem?.product_id) {
      const { data: prodRow } = await supabase
        .from("products")
        .select("name, stock")
        .eq("id", existingItem.product_id)
        .maybeSingle();
      const stock = typeof prodRow?.stock === "number" ? prodRow.stock : 0;
      if (stock <= 0) {
        throw new Error(`"${prodRow?.name || "This product"}" is currently out of stock.`);
      }
      if (quantity > stock) {
        throw new Error(`Only ${stock} unit(s) of "${prodRow?.name || "this product"}" available in stock.`);
      }
    }

    if (existingItem?.customization_id) {
      const validation = validateCustomOrderQuantity(quantity);
      if (!validation.valid) {
        throw new Error(
          validation.error || `Custom soap orders require at least ${CUSTOM_MIN_QUANTITY} soaps.`,
        );
      }
    }

    const { data, error } = await supabase
      .from("cart_items")
      .update({ quantity })
      .eq("id", cartItemId)
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  async removeFromCart(cartItemId: string) {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    // Fetch item first to get product info for notification
    const { data: item } = await supabase
      .from("cart_items")
      .select("product_id, customization_id")
      .eq("id", cartItemId)
      .maybeSingle();

    const { error } = await supabase.from("cart_items").delete().eq("id", cartItemId);
    if (error) throw error;

    if (user && item) {
      let productName = "Custom Soap";
      if (item.product_id) {
        const prod = await productService.getProductById(item.product_id);
        productName = prod?.name || "Soap";
      }
      await supabase.from("notifications").insert({
        user_id: user.id,
        title: "Removed from Bag",
        message: `Removed ${productName} from your bag.`,
      });
    }
  },

  async clearCart() {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    const { error } = await supabase.from("cart_items").delete().eq("user_id", user.id);
    if (error) throw error;
  },
};
