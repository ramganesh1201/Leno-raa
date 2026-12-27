import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import {
  AlertTriangle,
  Award,
  BarChart3,
  DollarSign,
  GraduationCap,
  ShoppingBag,
  Target,
  Users,
} from "lucide-react";
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const sb = supabase as any;

export const Route = createFileRoute("/admin/analytics")({
  component: AdminAnalyticsPage,
});

function StatCard({ title, value, icon: Icon, subtitle }: any) {
  return (
    <div className="bg-white dark:bg-neutral-900 p-5 rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-sm">
      <div className="flex justify-between items-start mb-3">
        <div className="w-10 h-10 rounded-xl bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center text-neutral-600 dark:text-neutral-300">
          <Icon size={20} />
        </div>
      </div>
      <h3 className="text-neutral-500 dark:text-neutral-400 text-xs font-medium uppercase tracking-wider">
        {title}
      </h3>
      <div className="text-2xl font-bold text-neutral-900 dark:text-white mt-1 tabular-nums">
        {value}
      </div>
      {subtitle && <p className="text-xs text-neutral-400 mt-1">{subtitle}</p>}
    </div>
  );
}

function AdminAnalyticsPage() {
  const { data: analytics, isLoading } = useQuery({
    queryKey: ["admin_analytics"],
    queryFn: async () => {
      const [
        ordersRes,
        profilesRes,
        productsRes,
        orderItemsRes,
        courseOrdersRes,
        entRes,
        lessonsRes,
        progressRes,
        certsRes,
      ] = await Promise.all([
        supabase.from("orders").select("id, total, created_at, payment_status, order_status"),
        supabase.from("profiles").select("id"),
        supabase.from("products").select("id, name, stock"),
        supabase.from("order_items").select("product_id, quantity, price"),
        sb.from("course_orders").select("id, amount, payment_status, created_at"),
        sb.from("course_entitlements").select("id, course_id, user_id, status"),
        sb.from("course_lessons").select("id, course_id, day_number, title, is_published").order("day_number", { ascending: true }),
        sb.from("lesson_progress").select("lesson_id, user_id, completed"),
        sb.from("course_certificates").select("id, status"),
      ]);

      const orders = ordersRes.data || [];
      const profiles = profilesRes.data || [];
      const products = productsRes.data || [];
      const orderItems = orderItemsRes.data || [];

      const verifiedOrders = orders.filter((o: any) => o.payment_status === "Verified");
      const totalRevenue = verifiedOrders.reduce((sum: number, o: any) => sum + Number(o.total || 0), 0);
      const orderCount = verifiedOrders.length;
      const aov = orderCount > 0 ? totalRevenue / orderCount : 0;

      const lowStockProducts = products.filter((p: any) => (p.stock ?? 0) <= 10);
      const totalProductsSold = orderItems.reduce((sum: number, item: any) => sum + Number(item.quantity || 0), 0);

      // Best sellers
      const productSales: Record<string, { sold: number; revenue: number }> = {};
      orderItems.forEach((item: any) => {
        if (!item.product_id) return;
        if (!productSales[item.product_id]) productSales[item.product_id] = { sold: 0, revenue: 0 };
        productSales[item.product_id].sold += Number(item.quantity || 0);
        productSales[item.product_id].revenue += Number(item.quantity || 0) * Number(item.price || 0);
      });

      const topProducts = Object.entries(productSales)
        .map(([productId, d]) => ({
          name: products.find((p: any) => p.id === productId)?.name || "Archived Product",
          sold: d.sold,
          revenue: d.revenue,
        }))
        .sort((a, b) => b.revenue - a.revenue)
        .slice(0, 5);

      // 30-day revenue timeline
      const last30Days = [...Array(30)].map((_, i) => {
        const d = new Date();
        d.setDate(d.getDate() - (29 - i));
        return {
          date: d.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
          revenue: 0,
          fullDate: d,
        };
      });

      verifiedOrders.forEach((o: any) => {
        const od = new Date(o.created_at);
        const match = last30Days.find(
          (d) =>
            d.fullDate.getDate() === od.getDate() &&
            d.fullDate.getMonth() === od.getMonth() &&
            d.fullDate.getFullYear() === od.getFullYear(),
        );
        if (match) match.revenue += Number(o.total || 0);
      });

      // Academy real analytics
      const courseOrders = courseOrdersRes?.data || [];
      const approvedCourseOrders = courseOrders.filter((o: any) => o.payment_status === "approved");
      const academyRevenue = approvedCourseOrders.reduce((s: number, o: any) => s + Number(o.amount || 0), 0);
      const entitlements = (entRes?.data || []).filter((e: any) => e.status === "active");
      const lessons = (lessonsRes?.data || []).filter((l: any) => l.is_published && l.day_number);
      const progress = progressRes?.data || [];
      const certs = certsRes?.data || [];
      const validCerts = certs.filter((c: any) => c.status === "valid").length;

      const dayDropOff = lessons.map((l: any) => {
        const completed = progress.filter((p: any) => p.lesson_id === l.id && p.completed).length;
        return { day: `Day ${l.day_number}`, title: l.title, completed };
      });

      const completionRate =
        entitlements.length > 0 && certs.length >= 0
          ? `${Math.round((validCerts / entitlements.length) * 100)}%`
          : "0%";

      return {
        totalRevenue,
        academyRevenue,
        orderCount,
        aov,
        customerCount: profiles.length,
        totalProductsSold,
        lowStockProducts,
        topProducts,
        timeline: last30Days,
        activeEnrollments: entitlements.length,
        validCerts,
        completionRate,
        dayDropOff,
      };
    },
  });

  if (isLoading) {
    return (
      <div className="animate-pulse space-y-6">
        <div className="h-8 bg-neutral-200 dark:bg-neutral-800 rounded w-48" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 bg-neutral-200 dark:bg-neutral-800 rounded-2xl" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Analytics</h1>
        <p className="text-neutral-500 mt-1">
          Real database metrics across store sales, inventory, and Soap Academy (zero mock data).
        </p>
      </div>

      {/* Store KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Store Revenue"
          value={`₹${(analytics?.totalRevenue || 0).toLocaleString("en-IN")}`}
          icon={DollarSign}
          subtitle="Verified store orders"
        />
        <StatCard
          title="Verified Orders"
          value={analytics?.orderCount || 0}
          icon={ShoppingBag}
        />
        <StatCard
          title="Avg. Order Value"
          value={`₹${Math.round(analytics?.aov || 0).toLocaleString("en-IN")}`}
          icon={Target}
        />
        <StatCard
          title="Total Customers"
          value={analytics?.customerCount || 0}
          icon={Users}
        />
      </div>

      {/* Academy & Inventory KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Academy Revenue"
          value={`₹${(analytics?.academyRevenue || 0).toLocaleString("en-IN")}`}
          icon={GraduationCap}
          subtitle={`${analytics?.activeEnrollments || 0} active enrollments`}
        />
        <StatCard
          title="Completion Rate"
          value={analytics?.completionRate || "0%"}
          icon={BarChart3}
          subtitle="Certificates / active students"
        />
        <StatCard
          title="Certificates Issued"
          value={analytics?.validCerts || 0}
          icon={Award}
        />
        <StatCard
          title="Low / Out of Stock"
          value={analytics?.lowStockProducts?.length || 0}
          icon={AlertTriangle}
          subtitle="Products with ≤10 units"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-sm p-6 flex flex-col min-h-[380px]">
          <h2 className="text-lg font-bold mb-6">Store Revenue Timeline (30 Days)</h2>
          <div className="flex-1 min-h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={analytics?.timeline || []}>
                <defs>
                  <linearGradient id="colorAnalyticsRev" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: "#888888" }} dy={10} />
                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: "#888888" }} tickFormatter={(val) => `₹${val}`} />
                <Tooltip contentStyle={{ borderRadius: "12px", border: "none", boxShadow: "0 4px 20px rgba(0,0,0,0.1)" }} />
                <Area type="monotone" dataKey="revenue" stroke="#3b82f6" strokeWidth={3} fillOpacity={1} fill="url(#colorAnalyticsRev)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-sm p-6 space-y-4">
          <h2 className="text-lg font-bold">Top Best Sellers</h2>
          {analytics?.topProducts?.length === 0 ? (
            <div className="text-center text-sm text-neutral-500 py-8">No sales data yet</div>
          ) : (
            <div className="space-y-3">
              {analytics?.topProducts?.map((product: any, idx: number) => (
                <div
                  key={idx}
                  className="flex justify-between items-center bg-neutral-50 dark:bg-neutral-800/50 p-3 rounded-xl border border-neutral-200 dark:border-neutral-800"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-6 h-6 rounded-full bg-neutral-200 dark:bg-neutral-700 flex items-center justify-center text-xs font-bold shrink-0">
                      {idx + 1}
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-medium truncate">{product.name}</div>
                      <div className="text-xs text-neutral-500">{product.sold} sold</div>
                    </div>
                  </div>
                  <div className="font-bold text-sm shrink-0">
                    ₹{product.revenue.toLocaleString("en-IN")}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 7-Day Lesson Drop-off + Low-Stock Alert Lists */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-sm p-6 space-y-4">
          <h2 className="text-lg font-bold">7-Day Video Course Progress</h2>
          {analytics?.dayDropOff?.length === 0 ? (
            <p className="text-xs text-neutral-500">
              No sequential day lessons published yet. Seed them inside Admin Course Content.
            </p>
          ) : (
            <div className="space-y-2.5">
              {analytics?.dayDropOff?.map((d: any) => (
                <div key={d.day} className="flex items-center justify-between text-sm gap-3">
                  <span className="truncate text-neutral-700 dark:text-neutral-300">{d.title}</span>
                  <span className="font-mono font-semibold text-xs px-2.5 py-0.5 rounded-full bg-neutral-100 dark:bg-neutral-800 shrink-0">
                    {d.completed} completed
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-sm p-6 space-y-4">
          <h2 className="text-lg font-bold flex items-center gap-2">
            <AlertTriangle size={18} className="text-amber-500" /> Low / Out-of-Stock Products
          </h2>
          {analytics?.lowStockProducts?.length === 0 ? (
            <p className="text-xs text-emerald-600">All products have healthy inventory (&gt;10 units).</p>
          ) : (
            <div className="space-y-2.5">
              {analytics?.lowStockProducts?.map((p: any) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between text-sm rounded-xl border border-neutral-200 dark:border-neutral-800 px-3.5 py-2.5"
                >
                  <span className="font-medium truncate">{p.name}</span>
                  <span
                    className={`font-mono text-xs font-bold shrink-0 ${
                      (p.stock ?? 0) === 0 ? "text-rose-600" : "text-amber-600"
                    }`}
                  >
                    {p.stock ?? 0} in stock
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
