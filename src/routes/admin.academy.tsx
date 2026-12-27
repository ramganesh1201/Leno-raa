import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  AlertCircle,
  Award,
  Bell,
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  GraduationCap,
  PlayCircle,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Users,
  X,
  XCircle,
} from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  academyKeys,
  useAdminAcademyNotifications,
  useAdminAcademyOverview,
} from "@/hooks/useAcademy";
import { academyService } from "@/services/academy.service";
import { formatAcademyPrice, type CourseOrder } from "@/lib/academy";

export const Route = createFileRoute("/admin/academy")({
  head: () => ({ meta: [{ title: "Academy Management — Lenoraa Admin" }] }),
  component: AdminAcademyPage,
});

function AdminAcademyPage() {
  const queryClient = useQueryClient();
  const { data, isLoading, error } = useAdminAcademyOverview();
  const {
    notifications,
    unreadCount,
    markRead,
  } = useAdminAcademyNotifications();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [showNotifs, setShowNotifs] = useState(false);
  const [showCerts, setShowCerts] = useState(false);

  const { data: certificates = [], error: certError, refetch: refetchCerts } = useQuery({
    queryKey: ["admin_academy_certificates"],
    queryFn: () => academyService.getAdminCertificates(),
    enabled: showCerts,
  });

  const [selectedOrder, setSelectedOrder] = useState<CourseOrder | null>(null);
  const [proofUrl, setProofUrl] = useState<string | null>(null);
  const [proofLoading, setProofLoading] = useState(false);
  const [proofError, setProofError] = useState<string | null>(null);

  const [confirmDecision, setConfirmDecision] = useState<"approved" | "rejected" | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const orders = data?.orders || [];
  const stats = data?.stats || {
    totalEnrollments: 0,
    pendingSubmissions: 0,
    approvedPayments: 0,
    rejectedPayments: 0,
    activeStudents: 0,
    videoCourseSales: 0,
    pdfCourseSales: 0,
    totalVerifiedRevenue: 0,
  };

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== "all" && o.payment_status !== statusFilter) return false;
      if (!q) return true;
      return (
        o.order_number.toLowerCase().includes(q) ||
        o.customer_name.toLowerCase().includes(q) ||
        o.customer_email.toLowerCase().includes(q) ||
        (o.course?.title || "").toLowerCase().includes(q) ||
        (o.payments?.[0]?.utr_reference || "").toLowerCase().includes(q)
      );
    });
  }, [orders, search, statusFilter]);

  const openOrderModal = async (order: CourseOrder) => {
    setSelectedOrder(order);
    setConfirmDecision(null);
    setRejectionReason("");
    setActionError(null);
    setProofUrl(null);
    setProofError(null);

    const latestPayment = order.payments?.[0];
    if (latestPayment?.screenshot_path) {
      setProofLoading(true);
      try {
        const url = await academyService.getSignedPaymentProofUrl(latestPayment.screenshot_path);
        setProofUrl(url);
      } catch (err: any) {
        setProofError(err?.message || "Could not load private payment screenshot.");
      } finally {
        setProofLoading(false);
      }
    }
  };

  const handleConfirmReview = async () => {
    if (!selectedOrder || !confirmDecision) return;
    const latestPayment = selectedOrder.payments?.[0];
    if (!latestPayment) {
      setActionError("No payment submission record exists for this order.");
      return;
    }
    if (confirmDecision === "rejected" && !rejectionReason.trim()) {
      setActionError("Please enter a clear rejection reason before rejecting.");
      return;
    }

    setActionBusy(true);
    setActionError(null);
    try {
      await academyService.reviewCoursePayment({
        orderId: selectedOrder.id,
        paymentId: latestPayment.id,
        decision: confirmDecision,
        rejectionReason: confirmDecision === "rejected" ? rejectionReason.trim() : undefined,
      });
      await queryClient.invalidateQueries({ queryKey: academyKeys.adminOverview });
      await queryClient.invalidateQueries({ queryKey: academyKeys.adminNotifications });
      setSelectedOrder(null);
      setConfirmDecision(null);
    } catch (err: any) {
      setActionError(err?.message || "Payment review action failed.");
    } finally {
      setActionBusy(false);
    }
  };

  const handleEntitlementChange = async (
    entitlementId: string,
    status: "active" | "suspended" | "revoked",
  ) => {
    setActionBusy(true);
    setActionError(null);
    try {
      await academyService.setEntitlementStatus(entitlementId, status);
      await queryClient.invalidateQueries({ queryKey: academyKeys.adminOverview });
      setSelectedOrder(null);
    } catch (err: any) {
      setActionError(err?.message || "Failed to update entitlement status.");
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-neutral-900 dark:text-white">
            Soap Academy Management
          </h1>
          <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-1">
            Verify UPI payment proofs, approve enrollments atomically, and monitor student access.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowCerts((v) => !v)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-sm font-medium hover:bg-neutral-50 dark:hover:bg-neutral-800 transition-colors"
          >
            <Award size={16} />
            Certificates
          </button>
          <button
            type="button"
            onClick={() => setShowNotifs((v) => !v)}
            className="relative inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-sm font-medium hover:bg-neutral-50 dark:hover:bg-neutral-800 transition-colors"
          >
            <Bell size={16} />
            Academy Alerts
            {unreadCount > 0 && (
              <span className="ml-0.5 inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-amber-500 text-white text-[11px] font-bold">
                {unreadCount}
              </span>
            )}
          </button>
          <Link
            to="/admin/academy-content"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 text-sm font-medium hover:opacity-90 transition-opacity"
          >
            <BookOpen size={16} /> Manage Course Content
          </Link>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/30 p-4 text-sm text-red-700 dark:text-red-300 flex items-start gap-2.5">
          <AlertCircle size={18} className="shrink-0 mt-0.5" />
          <div>
            <div className="font-semibold">Academy tables not reachable</div>
            <p className="text-xs mt-0.5 opacity-90">
              Please apply migration{" "}
              <code className="font-mono">supabase/migrations/20261226030000_soap_academy_lms.sql</code>{" "}
              in Supabase SQL Editor.
            </p>
          </div>
        </div>
      )}

      {/* Certificates Panel */}
      {showCerts && (
        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 space-y-3 shadow-sm">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-semibold text-sm">
              <Award size={16} className="text-amber-500" />
              Issued Certificates ({certificates.length})
            </div>
            <button type="button" onClick={() => setShowCerts(false)} className="text-neutral-400 hover:text-neutral-600">
              <X size={16} />
            </button>
          </div>
          {certError ? (
            <p className="text-xs text-amber-600">
              Apply migration <code className="font-mono">20261227000000_safe_production_upgrade.sql</code>{" "}
              to manage certificates.
            </p>
          ) : certificates.length === 0 ? (
            <p className="text-xs text-neutral-500 py-3">
              No certificates issued yet. Certificates generate only after a student completes all 7 verified days.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left min-w-[680px]">
                <thead className="uppercase tracking-wider text-neutral-500 border-b border-neutral-200 dark:border-neutral-800">
                  <tr>
                    <th className="py-2 pr-3">Code</th>
                    <th className="py-2 pr-3">Student</th>
                    <th className="py-2 pr-3">Course</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                  {certificates.map((cert) => (
                    <tr key={cert.id}>
                      <td className="py-2.5 pr-3 font-mono font-semibold">{cert.certificate_code}</td>
                      <td className="py-2.5 pr-3">{cert.student_name}</td>
                      <td className="py-2.5 pr-3">{cert.course_title}</td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`px-2 py-0.5 rounded-full font-semibold uppercase text-[10px] ${
                            cert.status === "valid"
                              ? "bg-emerald-500/15 text-emerald-600"
                              : "bg-red-500/15 text-red-600"
                          }`}
                        >
                          {cert.status}
                        </span>
                      </td>
                      <td className="py-2.5 text-right space-x-2">
                        {cert.status === "valid" && (
                          <button
                            type="button"
                            onClick={async () => {
                              const reason = prompt("Reason for revoking this certificate:");
                              if (!reason) return;
                              try {
                                await academyService.revokeCertificate(cert.id, reason);
                                await refetchCerts();
                                toast.success("Certificate revoked (audited).");
                              } catch (err: any) {
                                toast.error(err?.message || "Failed to revoke.");
                              }
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-red-300 text-red-600 hover:bg-red-50"
                          >
                            <ShieldAlert size={12} /> Revoke
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={async () => {
                            const updatedName = prompt("Student name for reissued certificate:", cert.student_name);
                            if (updatedName === null) return;
                            try {
                              await academyService.reissueCertificate(cert.id, updatedName, "Admin reissue");
                              await refetchCerts();
                              toast.success("Certificate reissued (audited).");
                            } catch (err: any) {
                              toast.error(err?.message || "Failed to reissue.");
                            }
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800"
                        >
                          <RotateCcw size={12} /> Reissue
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Realtime Notification Panel */}
      {showNotifs && (
        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 space-y-3 shadow-sm">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-semibold text-sm">
              <Bell size={16} className="text-amber-500" />
              Real-Time Academy Notifications ({unreadCount} unread)
            </div>
            <div className="flex items-center gap-3">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={() => markRead.mutate(undefined)}
                  className="text-xs font-medium text-amber-600 dark:text-amber-400 hover:underline inline-flex items-center gap-1"
                >
                  <Check size={13} /> Mark all read
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowNotifs(false)}
                className="text-neutral-400 hover:text-neutral-600"
              >
                <X size={16} />
              </button>
            </div>
          </div>
          {notifications.length === 0 ? (
            <p className="text-xs text-neutral-500 py-4 text-center">
              No academy notifications yet. New payment submissions appear here in real time.
            </p>
          ) : (
            <div className="max-h-64 overflow-y-auto divide-y divide-neutral-100 dark:divide-neutral-800">
              {notifications.map((n) => (
                <div
                  key={n.id}
                  className={`py-3 flex items-start justify-between gap-3 ${
                    n.is_read ? "opacity-70" : ""
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold flex items-center gap-2">
                      {!n.is_read && <span className="w-2 h-2 rounded-full bg-amber-500" />}
                      {n.title}
                    </div>
                    <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
                      {n.message}
                    </p>
                    <p className="text-[11px] text-neutral-400 mt-1">
                      {new Date(n.created_at).toLocaleString("en-IN")}
                    </p>
                  </div>
                  {!n.is_read && (
                    <button
                      type="button"
                      onClick={() => markRead.mutate(n.id)}
                      className="text-[11px] px-2.5 py-1 rounded-lg border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800 shrink-0"
                    >
                      Mark read
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: "Total Enrollments", value: stats.totalEnrollments, icon: GraduationCap },
          {
            label: "Pending Verification",
            value: stats.pendingSubmissions,
            icon: Clock,
            accent: stats.pendingSubmissions > 0,
          },
          { label: "Approved Payments", value: stats.approvedPayments, icon: CheckCircle2 },
          { label: "Rejected Payments", value: stats.rejectedPayments, icon: XCircle },
          { label: "Active Students", value: stats.activeStudents, icon: Users },
          { label: "Video Course Sales", value: stats.videoCourseSales, icon: PlayCircle },
          { label: "PDF Course Sales", value: stats.pdfCourseSales, icon: FileText },
          {
            label: "Verified Revenue",
            value: formatAcademyPrice(stats.totalVerifiedRevenue),
            icon: ShieldCheck,
          },
        ].map(({ label, value, icon: Icon, accent }) => (
          <div
            key={label}
            className={`rounded-2xl border p-4 sm:p-5 bg-white dark:bg-neutral-900 ${
              accent
                ? "border-amber-400 dark:border-amber-500/60"
                : "border-neutral-200 dark:border-neutral-800"
            }`}
          >
            <div className="flex items-center justify-between text-neutral-500 dark:text-neutral-400 mb-2">
              <span className="text-xs font-medium">{label}</span>
              <Icon size={16} className={accent ? "text-amber-500" : ""} />
            </div>
            <div className="text-2xl font-semibold text-neutral-900 dark:text-white tabular-nums">
              {isLoading ? "—" : value}
            </div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search
            size={16}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by Order ID, student, email, course, or UTR..."
            className="w-full rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 pl-10 pr-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-neutral-300 dark:focus:ring-neutral-700"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 px-4 py-2.5 text-sm outline-none"
        >
          <option value="all">All statuses</option>
          <option value="submitted">Pending verification</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
          <option value="awaiting_payment">Awaiting payment</option>
        </select>
      </div>

      {/* Orders Table */}
      <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left min-w-[820px]">
            <thead className="text-[11px] uppercase tracking-wider text-neutral-500 bg-neutral-50 dark:bg-neutral-800/60 border-b border-neutral-200 dark:border-neutral-800">
              <tr>
                <th className="px-4 py-3.5">Order ID</th>
                <th className="px-4 py-3.5">Customer</th>
                <th className="px-4 py-3.5">Email</th>
                <th className="px-4 py-3.5">Course</th>
                <th className="px-4 py-3.5">Amount</th>
                <th className="px-4 py-3.5">Payment Ref</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="px-4 py-3.5">Date</th>
                <th className="px-4 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
              {isLoading ? (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-neutral-500">
                    Loading academy enrollments...
                  </td>
                </tr>
              ) : filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-neutral-500">
                    No course enrollment orders match your filters.
                  </td>
                </tr>
              ) : (
                filteredOrders.map((order) => {
                  const utr = order.payments?.[0]?.utr_reference || "—";
                  const badgeCls =
                    order.payment_status === "approved"
                      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                      : order.payment_status === "submitted"
                        ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                        : order.payment_status === "rejected"
                          ? "bg-red-500/15 text-red-700 dark:text-red-300"
                          : "bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300";

                  return (
                    <tr key={order.id} className="hover:bg-neutral-50/70 dark:hover:bg-neutral-800/40">
                      <td className="px-4 py-3.5 font-mono text-xs font-medium">
                        {order.order_number}
                      </td>
                      <td className="px-4 py-3.5 font-medium">{order.customer_name}</td>
                      <td className="px-4 py-3.5 text-neutral-500 dark:text-neutral-400 text-xs">
                        {order.customer_email}
                      </td>
                      <td className="px-4 py-3.5 text-xs">{order.course?.title || "—"}</td>
                      <td className="px-4 py-3.5 font-semibold tabular-nums">
                        {formatAcademyPrice(order.amount)}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs">{utr}</td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex px-2.5 py-1 rounded-full text-[11px] font-semibold capitalize ${badgeCls}`}
                        >
                          {order.payment_status.replace("_", " ")}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-neutral-500">
                        {new Date(order.created_at).toLocaleDateString("en-IN")}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => openOrderModal(order)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 text-xs font-medium hover:bg-neutral-100 dark:hover:bg-neutral-800"
                        >
                          <Eye size={13} /> Review
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Order Verification Modal */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-neutral-200 dark:border-neutral-800 sticky top-0 bg-white dark:bg-neutral-900">
              <div>
                <h2 className="font-serif text-xl font-semibold">
                  Review Order {selectedOrder.order_number}
                </h2>
                <p className="text-xs text-neutral-500">{selectedOrder.course?.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="p-2 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-6 space-y-6">
              <div className="grid sm:grid-cols-2 gap-4 text-sm">
                <div className="space-y-1">
                  <div className="text-xs text-neutral-500 uppercase tracking-wider">Customer</div>
                  <div className="font-semibold">{selectedOrder.customer_name}</div>
                  <div className="text-xs text-neutral-500">{selectedOrder.customer_email}</div>
                  {selectedOrder.customer_phone && (
                    <div className="text-xs text-neutral-500">{selectedOrder.customer_phone}</div>
                  )}
                </div>
                <div className="space-y-1">
                  <div className="text-xs text-neutral-500 uppercase tracking-wider">
                    Payment Details
                  </div>
                  <div className="font-semibold tabular-nums">
                    {formatAcademyPrice(selectedOrder.amount)}
                  </div>
                  <div className="text-xs font-mono">
                    UTR: {selectedOrder.payments?.[0]?.utr_reference || "Not submitted"}
                  </div>
                  <div className="text-xs capitalize text-neutral-500">
                    Status: {selectedOrder.payment_status.replace("_", " ")}
                  </div>
                </div>
              </div>

              {/* Screenshot viewer */}
              <div className="space-y-2">
                <div className="text-xs text-neutral-500 uppercase tracking-wider">
                  Payment Screenshot (Private Bucket)
                </div>
                {proofLoading ? (
                  <div className="h-48 rounded-xl bg-neutral-100 dark:bg-neutral-800 animate-pulse flex items-center justify-center text-xs text-neutral-500">
                    Generating signed screenshot URL...
                  </div>
                ) : proofError ? (
                  <div className="p-4 rounded-xl bg-red-500/10 text-red-600 text-xs">{proofError}</div>
                ) : proofUrl ? (
                  <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 overflow-hidden bg-neutral-50 dark:bg-neutral-950">
                    <img
                      src={proofUrl}
                      alt="Submitted UPI payment proof"
                      className="w-full max-h-80 object-contain mx-auto"
                    />
                  </div>
                ) : (
                  <div className="p-6 rounded-xl border border-dashed border-neutral-300 dark:border-neutral-700 text-center text-xs text-neutral-500">
                    No screenshot uploaded yet.
                  </div>
                )}
              </div>

              {/* Audit timestamps */}
              {(selectedOrder.verified_at || selectedOrder.rejection_reason) && (
                <div className="rounded-xl bg-neutral-50 dark:bg-neutral-800/50 p-4 text-xs space-y-1">
                  {selectedOrder.verified_at && (
                    <div>
                      Reviewed on:{" "}
                      <span className="font-medium">
                        {new Date(selectedOrder.verified_at).toLocaleString("en-IN")}
                      </span>
                    </div>
                  )}
                  {selectedOrder.rejection_reason && (
                    <div className="text-red-600 dark:text-red-400">
                      Rejection reason: {selectedOrder.rejection_reason}
                    </div>
                  )}
                </div>
              )}

              {/* Entitlement controls when already granted */}
              {selectedOrder.entitlement && (
                <div className="rounded-xl border border-neutral-200 dark:border-neutral-700 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-xs uppercase tracking-wider text-neutral-500">
                      Course Entitlement Status
                    </div>
                    <div className="text-sm font-semibold capitalize mt-0.5">
                      {selectedOrder.entitlement.status}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    {(["active", "suspended", "revoked"] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        disabled={actionBusy || selectedOrder.entitlement?.status === st}
                        onClick={() => handleEntitlementChange(selectedOrder.entitlement!.id, st)}
                        className="px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 text-xs font-medium capitalize hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-40"
                      >
                        Set {st}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {actionError && (
                <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-600 dark:text-red-400">
                  {actionError}
                </div>
              )}

              {/* Approval / Rejection Controls */}
              {selectedOrder.payment_status === "submitted" && (
                <div className="border-t border-neutral-200 dark:border-neutral-800 pt-5 space-y-4">
                  {confirmDecision === null ? (
                    <div className="flex flex-wrap gap-3 justify-end">
                      <button
                        type="button"
                        onClick={() => setConfirmDecision("rejected")}
                        className="px-4 py-2.5 rounded-xl border border-red-300 dark:border-red-800 text-red-600 dark:text-red-400 text-sm font-medium hover:bg-red-50 dark:hover:bg-red-950/30"
                      >
                        Reject Payment
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDecision("approved")}
                        className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700"
                      >
                        Approve & Activate Access
                      </button>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-neutral-200 dark:border-neutral-700 p-4 space-y-3 bg-neutral-50 dark:bg-neutral-800/40">
                      <div className="text-sm font-semibold">
                        {confirmDecision === "approved"
                          ? "Confirm payment approval & atomic entitlement activation?"
                          : "Confirm payment rejection"}
                      </div>
                      {confirmDecision === "rejected" && (
                        <textarea
                          rows={2}
                          value={rejectionReason}
                          onChange={(e) => setRejectionReason(e.target.value)}
                          placeholder="Enter clear reason for rejection (shown to student)..."
                          className="w-full rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 p-3 text-sm outline-none"
                        />
                      )}
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmDecision(null)}
                          className="px-4 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-medium"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={actionBusy}
                          onClick={handleConfirmReview}
                          className={`px-4 py-2 rounded-lg text-xs font-semibold text-white ${
                            confirmDecision === "approved"
                              ? "bg-emerald-600 hover:bg-emerald-700"
                              : "bg-red-600 hover:bg-red-700"
                          }`}
                        >
                          {actionBusy ? "Processing..." : `Confirm ${confirmDecision}`}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
