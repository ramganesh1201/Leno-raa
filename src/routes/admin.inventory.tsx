import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { useState } from "react";
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  History,
  RefreshCw,
  Search,
} from "lucide-react";
import { academyService } from "@/services/academy.service";
import { resolveImageUrl } from "@/lib/imageResolver";
import { toast } from "sonner";

export const Route = createFileRoute("/admin/inventory")({
  component: AdminInventoryPage,
});

function AdminInventoryPage() {
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState("");
  const [stockFilter, setStockFilter] = useState("all");
  const [localStock, setLocalStock] = useState<Record<string, number>>({});
  const [localReason, setLocalReason] = useState<Record<string, string>>({});
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);

  const { data: products, isLoading } = useQuery({
    queryKey: ["admin_inventory"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("products")
        .select("*")
        .order("stock", { ascending: true });
      if (error) throw error;
      return (data || []).map((p: any) => ({
        ...p,
        stock: Math.max(0, Number(p.stock ?? 0)),
        weight: p.ui_metadata?.weight || (p.slug === "aloe-vera gel" ? "80 gm" : ""),
      }));
    },
  });

  const { data: movements = [], error: movementsError } = useQuery({
    queryKey: ["admin_inventory_movements"],
    queryFn: () => academyService.getInventoryMovements(),
    enabled: showHistory,
  });

  const filteredProducts = (products || []).filter((product: any) => {
    const matchesSearch =
      product.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      product.slug.toLowerCase().includes(searchQuery.toLowerCase());

    let matchesStock = true;
    if (stockFilter === "low") matchesStock = product.stock > 0 && product.stock <= 10;
    if (stockFilter === "out") matchesStock = product.stock === 0;
    if (stockFilter === "in") matchesStock = product.stock > 10;

    return matchesSearch && matchesStock;
  });

  const totalItems = products?.length || 0;
  const outOfStock = products?.filter((p: any) => p.stock === 0).length || 0;
  const lowStock = products?.filter((p: any) => p.stock > 0 && p.stock <= 10).length || 0;

  const handleUpdateStock = async (product: any) => {
    const raw = localStock[product.id];
    if (raw === undefined || !Number.isInteger(raw) || raw < 0) {
      toast.error("Please enter a valid non-negative integer stock quantity.");
      return;
    }

    const reason = (localReason[product.id] || "").trim() || "Verified physical count adjustment";
    const movementType = raw > product.stock ? "restock" : "adjustment";

    setUpdatingId(product.id);
    try {
      await academyService.adjustProductStock({
        productId: product.id,
        newStock: raw,
        movementType,
        reason,
      });
      await queryClient.invalidateQueries({ queryKey: ["admin_inventory"] });
      await queryClient.invalidateQueries({ queryKey: ["admin_inventory_movements"] });
      await queryClient.invalidateQueries({ queryKey: ["products"] });
      toast.success(`Updated ${product.name} stock to ${raw} (audited).`);
      setLocalReason((prev) => ({ ...prev, [product.id]: "" }));
    } catch (e: any) {
      toast.error(
        e?.message ||
          "Could not adjust stock via RPC. Ensure migration 20261227000000 is applied.",
      );
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Inventory Tracking</h1>
          <p className="text-neutral-500 mt-1">
            Real database stock counts, audited restocking, and low-stock alerts (no mock data).
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowHistory((v) => !v)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-sm font-medium hover:bg-neutral-50 dark:hover:bg-neutral-800 transition-colors"
        >
          <History size={16} />
          {showHistory ? "Hide Movement History" : "Stock Movement History"}
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-neutral-900 p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 shadow-sm flex items-center gap-4">
          <div className="w-10 h-10 rounded-lg bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
            <CheckCircle2 size={20} />
          </div>
          <div>
            <div className="text-2xl font-bold">{totalItems - outOfStock - lowStock}</div>
            <div className="text-xs text-neutral-500 font-medium uppercase tracking-wider">
              Healthy Stock (&gt;10)
            </div>
          </div>
        </div>
        <div className="bg-white dark:bg-neutral-900 p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 shadow-sm flex items-center gap-4">
          <div className="w-10 h-10 rounded-lg bg-amber-50 dark:bg-amber-500/10 text-amber-600 flex items-center justify-center">
            <AlertTriangle size={20} />
          </div>
          <div>
            <div className="text-2xl font-bold">{lowStock}</div>
            <div className="text-xs text-neutral-500 font-medium uppercase tracking-wider">
              Low Stock (1–10)
            </div>
          </div>
        </div>
        <div className="bg-white dark:bg-neutral-900 p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 shadow-sm flex items-center gap-4">
          <div className="w-10 h-10 rounded-lg bg-rose-50 dark:bg-rose-500/10 text-rose-600 flex items-center justify-center">
            <Archive size={20} />
          </div>
          <div>
            <div className="text-2xl font-bold">{outOfStock}</div>
            <div className="text-xs text-neutral-500 font-medium uppercase tracking-wider">
              Out of Stock (0)
            </div>
          </div>
        </div>
      </div>

      {/* Audit History Drawer */}
      {showHistory && (
        <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800 p-5 space-y-3 shadow-sm">
          <h2 className="font-semibold text-sm flex items-center gap-2">
            <History size={16} className="text-amber-500" /> Recent Stock Movements (Audited)
          </h2>
          {movementsError ? (
            <p className="text-xs text-amber-600">
              Apply migration <code className="font-mono">20261227000000_safe_production_upgrade.sql</code>{" "}
              to enable audited stock movement history.
            </p>
          ) : movements.length === 0 ? (
            <p className="text-xs text-neutral-500">No stock adjustments recorded yet.</p>
          ) : (
            <div className="overflow-x-auto max-h-64">
              <table className="w-full text-xs text-left min-w-[600px]">
                <thead className="uppercase tracking-wider text-neutral-500 border-b border-neutral-200 dark:border-neutral-800">
                  <tr>
                    <th className="py-2 pr-3">Date</th>
                    <th className="py-2 pr-3">Type</th>
                    <th className="py-2 pr-3">Change</th>
                    <th className="py-2 pr-3">Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                  {movements.map((m) => (
                    <tr key={m.id}>
                      <td className="py-2 pr-3 text-neutral-500">
                        {new Date(m.created_at).toLocaleString("en-IN")}
                      </td>
                      <td className="py-2 pr-3 uppercase font-semibold">{m.movement_type}</td>
                      <td className="py-2 pr-3 font-mono">
                        {m.previous_stock} → {m.new_stock} ({m.delta >= 0 ? `+${m.delta}` : m.delta})
                      </td>
                      <td className="py-2 pr-3 text-neutral-600 dark:text-neutral-300">{m.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Inventory Table */}
      <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-sm overflow-hidden flex flex-col">
        <div className="p-4 border-b border-neutral-200 dark:border-neutral-800 flex flex-col sm:flex-row gap-4 justify-between items-center bg-neutral-50 dark:bg-neutral-950/50">
          <div className="relative w-full sm:w-80">
            <Search
              className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400"
              size={16}
            />
            <input
              type="text"
              placeholder="Search products..."
              className="w-full bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg py-2 pl-10 pr-4 text-sm focus:border-blue-500 transition-colors outline-none"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
          <select
            className="w-full sm:w-48 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg py-2 px-4 text-sm outline-none"
            value={stockFilter}
            onChange={(e) => setStockFilter(e.target.value)}
          >
            <option value="all">All Stock Levels</option>
            <option value="in">In Stock (&gt;10)</option>
            <option value="low">Low Stock (1–10)</option>
            <option value="out">Out of Stock (0)</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[780px]">
            <thead>
              <tr className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950/50 text-xs font-bold uppercase tracking-widest text-neutral-500">
                <th className="p-4">Product</th>
                <th className="p-4 text-center">Weight</th>
                <th className="p-4 text-center">Current Stock</th>
                <th className="p-4 text-center">Status</th>
                <th className="p-4 text-right">Audited Restock / Adjust</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-neutral-500">
                    Loading inventory...
                  </td>
                </tr>
              ) : filteredProducts.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-12 text-center text-neutral-500">
                    No inventory records found.
                  </td>
                </tr>
              ) : (
                filteredProducts.map((product: any) => {
                  const stock = product.stock;
                  const status = stock <= 0 ? "out" : stock <= 10 ? "low" : "in";
                  const img = product.ui_metadata?.image || product.images?.[0];

                  return (
                    <tr
                      key={product.id}
                      className="border-b border-neutral-200 dark:border-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-800/50 transition-colors"
                    >
                      <td className="p-4">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-lg bg-neutral-100 dark:bg-neutral-800 overflow-hidden shrink-0 border border-neutral-200 dark:border-neutral-700">
                            {img ? (
                              <img
                                src={resolveImageUrl(img)}
                                alt={product.name}
                                className="w-full h-full object-cover"
                              />
                            ) : null}
                          </div>
                          <div>
                            <div className="font-medium text-sm text-neutral-900 dark:text-white">
                              {product.name}
                            </div>
                            <div className="text-[11px] text-neutral-500">₹{product.price}</div>
                          </div>
                        </div>
                      </td>
                      <td className="p-4 text-center text-xs text-neutral-500">
                        {product.weight || "—"}
                      </td>
                      <td className="p-4 text-center font-mono font-bold text-sm">{stock}</td>
                      <td className="p-4 text-center">
                        <span
                          className={`inline-flex px-2.5 py-0.5 rounded-full text-[10px] uppercase font-bold ${
                            status === "out"
                              ? "bg-rose-500/15 text-rose-600"
                              : status === "low"
                                ? "bg-amber-500/15 text-amber-600"
                                : "bg-emerald-500/15 text-emerald-600"
                          }`}
                        >
                          {status === "out" ? "Out of Stock" : status === "low" ? "Low Stock" : "In Stock"}
                        </span>
                      </td>
                      <td className="p-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <input
                            type="number"
                            min={0}
                            step={1}
                            placeholder={String(stock)}
                            value={localStock[product.id] ?? stock}
                            onChange={(e) =>
                              setLocalStock((prev) => ({
                                ...prev,
                                [product.id]: Math.max(0, parseInt(e.target.value, 10) || 0),
                              }))
                            }
                            className="w-20 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded-lg px-2 py-1.5 text-sm text-center outline-none focus:border-blue-500"
                          />
                          <input
                            type="text"
                            placeholder="Reason (audit)"
                            value={localReason[product.id] || ""}
                            onChange={(e) =>
                              setLocalReason((prev) => ({ ...prev, [product.id]: e.target.value }))
                            }
                            className="w-36 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded-lg px-2.5 py-1.5 text-xs outline-none focus:border-blue-500"
                          />
                          <button
                            type="button"
                            onClick={() => handleUpdateStock(product)}
                            disabled={updatingId === product.id}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 text-xs font-medium hover:opacity-90 disabled:opacity-50"
                            title="Save audited stock change"
                          >
                            <RefreshCw size={13} /> Save
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
