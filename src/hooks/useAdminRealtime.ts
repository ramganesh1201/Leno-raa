import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";

export function useAdminRealtime() {
  const queryClient = useQueryClient();

  useEffect(() => {
    // Listen to all relevant tables for admin dashboard
    const channel = supabase
      .channel("admin_realtime")
      .on("postgres_changes", { event: "*", schema: "public", table: "orders" }, () => {
        queryClient.invalidateQueries({ queryKey: ["admin"] });
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "products" }, () => {
        queryClient.invalidateQueries({ queryKey: ["admin"] });
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "profiles" }, () => {
        queryClient.invalidateQueries({ queryKey: ["admin"] });
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "reviews" }, () => {
        queryClient.invalidateQueries({ queryKey: ["admin"] });
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "payment_proofs" }, () => {
        queryClient.invalidateQueries({ queryKey: ["admin"] });
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "course_orders" }, () => {
        queryClient.invalidateQueries({ queryKey: ["admin", "academy"] });
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "course_payments" }, () => {
        queryClient.invalidateQueries({ queryKey: ["admin", "academy"] });
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "course_entitlements" }, () => {
        queryClient.invalidateQueries({ queryKey: ["admin", "academy"] });
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "admin_notifications" }, () => {
        queryClient.invalidateQueries({ queryKey: ["admin", "academy"] });
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "course_certificates" }, () => {
        queryClient.invalidateQueries({ queryKey: ["admin_academy_certificates"] });
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "inventory_movements" }, () => {
        queryClient.invalidateQueries({ queryKey: ["admin_inventory_movements"] });
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [queryClient]);
}
