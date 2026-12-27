import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { useState } from "react";
import {
  ArrowRight,
  GraduationCap,
  Mail,
  MapPin,
  Search,
  Shield,
  ShieldAlert,
  ShoppingBag,
  X,
} from "lucide-react";

const sb = supabase as any;

export const Route = createFileRoute("/admin/customers")({
  component: AdminCustomersPage,
});

function AdminCustomersPage() {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCustomer, setSelectedCustomer] = useState<any | null>(null);

  const {
    data: customers,
    isLoading,
    isError,
    error,
  } = useQuery({
    queryKey: ["admin_customers"],
    queryFn: async () => {
      // Never select sensitive tokens/credentials — only safe profile fields
      const { data: profiles, error: profErr } = await supabase
        .from("profiles")
        .select("id, email, full_name, role, created_at")
        .order("created_at", { ascending: false });

      if (profErr) throw new Error(profErr.message);

      const [{ data: orders }, { data: shipping }, entRes, courseOrdersRes] = await Promise.all([
        supabase
          .from("orders")
          .select("id, order_number, user_id, total, payment_status, order_status, created_at"),
        supabase.from("shipping_addresses").select("order_id, city, state"),
        sb.from("course_entitlements").select("user_id, course_id, status, granted_at, course:courses(title)"),
        sb.from("course_orders").select("user_id, order_number, amount, payment_status, created_at, course:courses(title)"),
      ]);

      const entitlements = entRes?.data || [];
      const courseOrders = courseOrdersRes?.data || [];

      return (profiles || []).map((p: any) => {
        const customerOrders = (orders || [])
          .filter((o: any) => o.user_id === p.id)
          .map((o: any) => ({
            ...o,
            shipping_addresses: (shipping || []).filter((s: any) => s.order_id === o.id),
          }));

        const verifiedOrders = customerOrders.filter((o: any) => o.payment_status === "Verified");
        const totalSpent = verifiedOrders.reduce((sum: number, o: any) => sum + Number(o.total || 0), 0);
        const lastOrder =
          customerOrders.length > 0
            ? customerOrders.reduce((latest: any, o: any) =>
                new Date(o.created_at) > new Date(latest.created_at) ? o : latest,
              )
            : null;

        let location = "Unknown";
        if (lastOrder?.shipping_addresses?.[0]) {
          location = `${lastOrder.shipping_addresses[0].city}, ${lastOrder.shipping_addresses[0].state}`;
        }

        return {
          ...p,
          totalSpent,
          orderCount: customerOrders.length,
          verifiedOrderCount: verifiedOrders.length,
          lastOrderDate: lastOrder ? lastOrder.created_at : null,
          location,
          orders: customerOrders,
          entitlements: entitlements.filter((e: any) => e.user_id === p.id),
          courseOrders: courseOrders.filter((co: any) => co.user_id === p.id),
        };
      });
    },
  });

  const filteredCustomers = (customers || []).filter(
    (c: any) =>
      (c.full_name || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
      (c.email || "").toLowerCase().includes(searchQuery.toLowerCase()),
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Customers</h1>
          <p className="text-neutral-500 mt-1">
            View customer profiles, store orders, and Academy entitlements securely.
          </p>
        </div>
      </div>

      <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-sm overflow-hidden flex flex-col">
        <div className="p-4 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950/50">
          <div className="relative w-full md:w-96">
            <Search
              className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400"
              size={16}
            />
            <input
              type="text"
              placeholder="Search by name or email..."
              className="w-full bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg py-2 pl-10 pr-4 text-sm focus:border-blue-500 outline-none"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[820px]">
            <thead>
              <tr className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950/50 text-xs font-bold uppercase tracking-widest text-neutral-500">
                <th className="p-4">Customer</th>
                <th className="p-4">Location</th>
                <th className="p-4">Orders</th>
                <th className="p-4">Academy</th>
                <th className="p-4">Total Spent</th>
                <th className="p-4">Joined</th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-neutral-500">
                    Loading customers...
                  </td>
                </tr>
              ) : isError ? (
                <tr>
                  <td colSpan={7} className="p-12 text-center text-red-500">
                    <ShieldAlert size={32} className="mx-auto mb-3 opacity-50" />
                    <p className="font-bold">Error loading customers</p>
                    <p className="text-sm opacity-80 mt-1">{(error as Error)?.message}</p>
                  </td>
                </tr>
              ) : filteredCustomers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-12 text-center text-neutral-500">
                    No customers found.
                  </td>
                </tr>
              ) : (
                filteredCustomers.map((customer: any) => (
                  <tr
                    key={customer.id}
                    className="border-b border-neutral-200 dark:border-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-800/50 transition-colors"
                  >
                    <td className="p-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 flex items-center justify-center font-bold text-sm shrink-0">
                          {(customer.full_name || customer.email || "?")[0].toUpperCase()}
                        </div>
                        <div>
                          <div className="font-medium text-neutral-900 dark:text-white flex items-center gap-2">
                            {customer.full_name || "Guest"}
                            {customer.role === "admin" && (
                              <Shield size={12} className="text-blue-500" title="Admin User" />
                            )}
                          </div>
                          <div className="text-xs text-neutral-500 flex items-center gap-1 mt-0.5">
                            <Mail size={10} />
                            {customer.email}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="p-4">
                      <div className="text-sm text-neutral-600 dark:text-neutral-400 flex items-center gap-1">
                        <MapPin size={12} className="text-neutral-400" />
                        {customer.location}
                      </div>
                    </td>
                    <td className="p-4">
                      <div className="text-sm font-medium">{customer.orderCount}</div>
                    </td>
                    <td className="p-4">
                      <div className="text-xs font-medium inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                        <GraduationCap size={13} />
                        {customer.entitlements.filter((e: any) => e.status === "active").length} active
                      </div>
                    </td>
                    <td className="p-4">
                      <div className="font-bold text-neutral-900 dark:text-white">
                        ₹{customer.totalSpent.toLocaleString("en-IN")}
                      </div>
                    </td>
                    <td className="p-4 text-sm text-neutral-500">
                      {new Date(customer.created_at).toLocaleDateString("en-IN")}
                    </td>
                    <td className="p-4 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedCustomer(customer)}
                        className="inline-flex items-center gap-1 text-sm font-medium text-blue-600 dark:text-blue-400 hover:underline"
                      >
                        View <ArrowRight size={15} />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Customer Detail Modal */}
      {selectedCustomer && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-neutral-200 dark:border-neutral-800 sticky top-0 bg-white dark:bg-neutral-900">
              <div>
                <h2 className="font-serif text-xl font-semibold">
                  {selectedCustomer.full_name || "Guest"}
                </h2>
                <p className="text-xs text-neutral-500">{selectedCustomer.email}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCustomer(null)}
                className="p-2 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-6 space-y-6 text-sm">
              <div className="grid sm:grid-cols-3 gap-3 text-xs">
                <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 p-3">
                  <div className="text-neutral-500 uppercase tracking-wider">Role</div>
                  <div className="font-semibold mt-1 capitalize">{selectedCustomer.role || "customer"}</div>
                </div>
                <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 p-3">
                  <div className="text-neutral-500 uppercase tracking-wider">Store Spend</div>
                  <div className="font-semibold mt-1">
                    ₹{selectedCustomer.totalSpent.toLocaleString("en-IN")}
                  </div>
                </div>
                <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 p-3">
                  <div className="text-neutral-500 uppercase tracking-wider">Joined</div>
                  <div className="font-semibold mt-1">
                    {new Date(selectedCustomer.created_at).toLocaleDateString("en-IN")}
                  </div>
                </div>
              </div>

              <div className="space-y-2.5">
                <h3 className="font-semibold flex items-center gap-2">
                  <ShoppingBag size={16} /> Store Order History ({selectedCustomer.orders.length})
                </h3>
                {selectedCustomer.orders.length === 0 ? (
                  <p className="text-xs text-neutral-500">No physical store orders yet.</p>
                ) : (
                  <div className="space-y-2">
                    {selectedCustomer.orders.map((o: any) => (
                      <div
                        key={o.id}
                        className="flex flex-wrap justify-between gap-2 rounded-xl border border-neutral-200 dark:border-neutral-800 p-3 text-xs"
                      >
                        <div>
                          <span className="font-mono font-semibold">{o.order_number}</span>
                          <span className="ml-2 text-neutral-500">
                            {new Date(o.created_at).toLocaleDateString("en-IN")}
                          </span>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="capitalize text-neutral-500">{o.order_status}</span>
                          <span className="font-semibold">₹{Number(o.total || 0).toLocaleString("en-IN")}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2.5">
                <h3 className="font-semibold flex items-center gap-2">
                  <GraduationCap size={16} /> Soap Academy Entitlements ({selectedCustomer.entitlements.length})
                </h3>
                {selectedCustomer.entitlements.length === 0 ? (
                  <p className="text-xs text-neutral-500">No Academy entitlements granted.</p>
                ) : (
                  <div className="space-y-2">
                    {selectedCustomer.entitlements.map((e: any, idx: number) => (
                      <div
                        key={idx}
                        className="flex justify-between items-center rounded-xl border border-neutral-200 dark:border-neutral-800 p-3 text-xs"
                      >
                        <span className="font-medium">{e.course?.title || "Academy Course"}</span>
                        <span className="uppercase font-semibold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600">
                          {e.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
