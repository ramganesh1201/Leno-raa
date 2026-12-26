import { createFileRoute, Link } from "@tanstack/react-router";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  FileText,
  GraduationCap,
  PlayCircle,
  XCircle,
} from "lucide-react";
import { useMyLearning } from "@/hooks/useAcademy";
import { formatAcademyPrice } from "@/lib/academy";
import envHerbalImg from "@/assets/env-herbal.webp";
import envNourishImg from "@/assets/env-nourish.webp";

export const Route = createFileRoute("/account/my-learning")({
  head: () => ({
    meta: [{ title: "My Learning — Leno-Raa Soap Academy" }],
  }),
  component: MyLearningPage,
});

function MyLearningPage() {
  const { data, isLoading, error } = useMyLearning();

  if (isLoading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-28 rounded-3xl bg-[color:var(--cream)]" />
        <div className="grid md:grid-cols-2 gap-6">
          <div className="h-64 rounded-3xl bg-[color:var(--cream)]" />
          <div className="h-64 rounded-3xl bg-[color:var(--cream)]" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="surface-glass rounded-3xl border border-red-500/20 p-8 space-y-3">
        <div className="flex items-center gap-2 text-red-600 text-sm font-semibold">
          <AlertCircle size={18} /> Unable to load your learning dashboard
        </div>
        <p className="text-xs text-[color:var(--muted-foreground)]">
          Please confirm the Soap Academy database migration has been applied or try refreshing.
        </p>
      </div>
    );
  }

  const orders = data?.orders || [];
  const entitlements = data?.entitlements || [];
  const progress = data?.progress || [];
  const lessonCounts = data?.lessonCounts || {};

  const activeEntitlements = entitlements.filter((e) => e.status === "active");
  const hasNothing = activeEntitlements.length === 0 && orders.length === 0;

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="surface-glass rounded-3xl border border-[color:var(--border)] p-7 sm:p-9 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="text-eyebrow text-[color:var(--gold)]">Soap Academy</div>
          <h1 className="text-display text-3xl sm:text-4xl mt-1.5">My Learning</h1>
          <p className="text-sm text-[color:var(--muted-foreground)] mt-1.5">
            Track your enrolled courses, payment verification status, and lesson progress.
          </p>
        </div>
        <Link to="/soap-academy" className="btn-ghost-lux shrink-0">
          Browse Academy <ArrowRight size={15} />
        </Link>
      </div>

      {hasNothing ? (
        <div className="rounded-3xl border border-dashed border-[color:var(--border)] bg-[color:var(--background)] p-12 text-center space-y-4">
          <GraduationCap size={38} className="mx-auto text-[color:var(--gold)]" strokeWidth={1.4} />
          <h2 className="text-display text-2xl">Start your handmade soap journey</h2>
          <p className="text-sm text-[color:var(--muted-foreground)] max-w-md mx-auto">
            You haven&apos;t enrolled in any courses yet. Explore the Soap Academy.
          </p>
          <div className="pt-2">
            <Link to="/soap-academy" className="btn-lux">
              Explore Soap Academy <ArrowRight size={15} />
            </Link>
          </div>
        </div>
      ) : (
        <>
          {/* Active Purchased Courses */}
          {activeEntitlements.length > 0 && (
            <section className="space-y-4">
              <h2 className="text-display text-2xl">My Purchased Courses</h2>
              <div className="grid md:grid-cols-2 gap-6">
                {activeEntitlements.map((ent) => {
                  const course = ent.course;
                  if (!course) return null;
                  const isVideo = course.course_type === "video";
                  const totalLessons = lessonCounts[course.id] || 0;
                  const courseProgress = progress.filter((p) => p.course_id === course.id);
                  const completedLessons = courseProgress.filter((p) => p.completed).length;
                  const remainingLessons = Math.max(0, totalLessons - completedLessons);
                  const pct =
                    totalLessons > 0 ? Math.min(100, Math.round((completedLessons / totalLessons) * 100)) : 0;
                  const lastAccessed = courseProgress[0];

                  return (
                    <article
                      key={ent.id}
                      className="rounded-3xl border border-[color:var(--border)] bg-[color:var(--background)] overflow-hidden flex flex-col shadow-sm"
                    >
                      <div className="relative aspect-[16/9] bg-[color:var(--cream)] overflow-hidden">
                        <img
                          src={course.cover_image || (isVideo ? envHerbalImg : envNourishImg)}
                          alt={course.title}
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute top-3 left-3 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[color:var(--ivory)]/95 text-[10px] font-semibold uppercase tracking-[0.12em]">
                          {isVideo ? <PlayCircle size={13} /> : <FileText size={13} />}
                          {isVideo ? "Video Course" : "PDF Course"}
                        </div>
                        <div className="absolute top-3 right-3 inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[color:var(--forest)] text-white text-[10px] font-semibold uppercase tracking-[0.12em]">
                          <CheckCircle2 size={12} /> Active
                        </div>
                      </div>

                      <div className="p-6 flex flex-col flex-1 space-y-4">
                        <div>
                          <h3 className="text-display text-2xl leading-snug">{course.title}</h3>
                          <p className="text-xs text-[color:var(--forest)] font-medium mt-1">
                            Your course is now available. Start learning!
                          </p>
                        </div>

                        <div className="space-y-2">
                          <div className="flex items-center justify-between text-xs text-[color:var(--muted-foreground)]">
                            <span>Progress</span>
                            <span className="font-semibold text-[color:var(--foreground)] tabular-nums">
                              {totalLessons > 0 ? `${pct}%` : "No published lessons yet"}
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-[color:var(--cream)] overflow-hidden">
                            <div
                              className="h-full bg-[color:var(--forest)] rounded-full transition-all duration-500"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          {totalLessons > 0 && (
                            <div className="flex items-center justify-between text-[11px] text-[color:var(--muted-foreground)]">
                              <span>{completedLessons} completed</span>
                              <span>{remainingLessons} remaining</span>
                            </div>
                          )}
                        </div>

                        <div className="text-[11px] text-[color:var(--muted-foreground)] space-y-1 border-t border-[color:var(--border)] pt-3">
                          <div>
                            Activated on {new Date(ent.granted_at).toLocaleDateString("en-IN")}
                          </div>
                          {lastAccessed && (
                            <div>
                              Last accessed{" "}
                              {new Date(lastAccessed.last_accessed_at).toLocaleDateString("en-IN")}
                            </div>
                          )}
                        </div>

                        <div className="mt-auto pt-2">
                          <Link
                            to="/my-learning/$courseId"
                            params={{ courseId: course.id }}
                            className="btn-lux w-full"
                          >
                            {lastAccessed ? "Continue Learning" : "Start Learning"}{" "}
                            <ArrowRight size={15} />
                          </Link>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          )}

          {/* Enrollment Orders & Payment Status */}
          {orders.length > 0 && (
            <section className="space-y-4">
              <h2 className="text-display text-2xl">Enrollment Orders & Verification</h2>
              <div className="space-y-3">
                {orders.map((order) => {
                  const status = order.payment_status;
                  const statusConfig =
                    status === "approved"
                      ? {
                          label: "Approved",
                          msg: "Your course is now available. Start learning!",
                          icon: CheckCircle2,
                          cls: "bg-[color:var(--forest)]/10 text-[color:var(--forest)] border-[color:var(--forest)]/20",
                        }
                      : status === "submitted"
                        ? {
                            label: "Pending Verification",
                            msg: "Your payment is awaiting verification.",
                            icon: Clock,
                            cls: "bg-[color:var(--gold)]/15 text-[color:var(--foreground)] border-[color:var(--gold)]/30",
                          }
                        : status === "rejected"
                          ? {
                              label: "Rejected",
                              msg: "Your payment could not be verified. Please review the reason and contact support if needed.",
                              icon: XCircle,
                              cls: "bg-red-500/10 text-red-700 border-red-500/20",
                            }
                          : {
                              label: "Awaiting Payment",
                              msg: "Complete UPI QR payment to submit verification.",
                              icon: Clock,
                              cls: "bg-[color:var(--cream)] text-[color:var(--muted-foreground)] border-[color:var(--border)]",
                            };
                  const StatusIcon = statusConfig.icon;

                  return (
                    <div
                      key={order.id}
                      className="rounded-2xl border border-[color:var(--border)] bg-[color:var(--background)] p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
                    >
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span className="font-semibold text-sm text-[color:var(--foreground)]">
                            {order.course?.title || "Soap Academy Course"}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider border ${statusConfig.cls}`}
                          >
                            <StatusIcon size={11} /> {statusConfig.label}
                          </span>
                        </div>
                        <div className="text-xs text-[color:var(--muted-foreground)] font-mono">
                          {order.order_number} · {formatAcademyPrice(order.amount)} ·{" "}
                          {new Date(order.created_at).toLocaleDateString("en-IN")}
                        </div>
                        <p className="text-xs text-[color:var(--foreground)]/80">
                          {statusConfig.msg}
                          {status === "rejected" && order.rejection_reason && (
                            <span className="block mt-1 text-red-700 font-medium">
                              Reason: {order.rejection_reason}
                            </span>
                          )}
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-2 shrink-0">
                        {status === "approved" ? (
                          <Link
                            to="/my-learning/$courseId"
                            params={{ courseId: order.course_id }}
                            className="btn-lux !py-2.5 !px-4"
                          >
                            Open Course
                          </Link>
                        ) : status === "awaiting_payment" || status === "rejected" ? (
                          <Link
                            to="/soap-academy/checkout/$orderId"
                            params={{ orderId: order.id }}
                            className="btn-lux !py-2.5 !px-4"
                          >
                            {status === "rejected" ? "Resubmit Proof" : "Pay via UPI QR"}
                          </Link>
                        ) : (
                          <Link
                            to="/soap-academy/checkout/$orderId"
                            params={{ orderId: order.id }}
                            className="btn-ghost-lux !py-2.5 !px-4"
                          >
                            View Status
                          </Link>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
