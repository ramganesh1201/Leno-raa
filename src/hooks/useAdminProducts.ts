import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { Database } from "@/types/supabase";

type ProductInsert = Database["public"]["Tables"]["products"]["Insert"];
type ProductUpdate = Database["public"]["Tables"]["products"]["Update"];

function invalidateCatalogQueries(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.invalidateQueries({ queryKey: ["admin_products"] });
  queryClient.invalidateQueries({ queryKey: ["admin_inventory"] });
  queryClient.invalidateQueries({ queryKey: ["admin_analytics"] });
  queryClient.invalidateQueries({ queryKey: ["products"] });
  queryClient.invalidateQueries({ queryKey: ["product"] });
}

export function useAdminProductsActions() {
  const queryClient = useQueryClient();

  const createProduct = useMutation({
    mutationFn: async (product: ProductInsert) => {
      const { data, error } = await supabase.from("products").insert(product).select().single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => invalidateCatalogQueries(queryClient),
  });

  const updateProduct = useMutation({
    mutationFn: async ({ id, updates }: { id: string; updates: ProductUpdate }) => {
      if (typeof updates.stock === "number" && updates.stock < 0) {
        throw new Error("Stock quantity cannot be negative.");
      }
      const { data, error } = await supabase
        .from("products")
        .update(updates)
        .eq("id", id)
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => invalidateCatalogQueries(queryClient),
  });

  const deleteProduct = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("products").delete().eq("id", id);

      if (error) throw error;
    },
    onSuccess: () => invalidateCatalogQueries(queryClient),
  });

  return {
    createProduct,
    updateProduct,
    deleteProduct,
  };
}
