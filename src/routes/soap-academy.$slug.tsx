import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  FileText,
  GraduationCap,
  Lock,
  PlayCircle,
  ShieldCheck,
} from "lucide-react";
import { useAcademyCourse, useMyLearning } from "@/hooks/useAcademy";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/hooks/useProfile";
import { academyService } from "@/services/academy.service";
import { formatAcademyPrice, SEVEN_DAY_VIDEO_CURRICULUM } from "@/lib/academy";
import envHerbalImg from "@/assets/env-herbal.webp";
import envNourishImg from "@/assets/env-nourish.webp";

export const Route = createFileRoute("/soap-academy/$slug")({
  head: () => ({
    meta: [
      { title: "Course Details — Leno-Raa Soap Academy" },
      {
        name: "description",
        content: "Review course outcomes, curriculum overview, and enroll securely via UPI QR.",
      },
    ],
  }),
  component: CourseDetailPage,
});

function CourseDetailPage() {
  const { slug } = Route.useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { profile } = useProfile();
  const { data, isLoading } = useAcademyCourse(slug);
  const { data: myLearning } = useMyLearning();

  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [showEnrollForm, setShowEnrollForm] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setCustomerName(
      profile?.full_name || user?.user_metadata?.full_name || user?.email?.split("@")[0] || "",
    );
    setCustomerEmail(profile?.email || user?.email || "");
    setCustomerPhone(profile?.phone || "");
  }, [profile, user]);

  if (isLoading) {
    return (
      <div className="min-h-screen pt-36 pb-24 px-6 lg:px-12">
        <div className="mx-auto max-w-[1160px] space-y-8 animate-pulse">
          <div className="h-6 w-40 rounded bg-[color:var(--cream)]" />
          <div className="grid lg:grid-cols-12 gap-10">
            <div className="lg:col-span-7 h-96 rounded-3xl bg-[color:var(--cream)]" />
            <div className="lg:col-span-5 h-96 rounded-3xl bg-[color:var(--cream)]" />
          </div>
        </div>
      </div>
    );
  }

  const course = data?.course;
  const modules = data?.modules || [];
  const previewLessons = data?.previewLessons || [];

  if (!course) {
    return (
      <div className="min-h-[70vh] pt-40 pb-24 px-6 flex items-center justify-center">
        <div className="max-w-md text-center space-y-5">
          <h1 className="text-display text-3xl">Course not found</h1>
          <p className="text-sm text-[color:var(--muted-foreground)]">
            The course you are looking for is unavailable or unpublished.
          </p>
          <Link to="/soap-academy" className="btn-lux">
            <ArrowLeft size={16} /> Back to Soap Academy
          </Link>
        </div>
      </div>
    );
  }

  const isVideo = course.course_type === "video";
  const coverImage = course.cover_image || (isVideo ? envHerbalImg : envNourishImg);

  const activeEntitlement = myLearning?.entitlements?.find(
    (e) => e.course_id === course.id && e.status === "active",
  );
  const existingOrder = myLearning?.orders?.find(
    (o) =>
      o.course_id === course.id &&
      (o.payment_status === "awaiting_payment" || o.payment_status === "submitted"),
  );

  const handleEnrollClick = () => {
    setError(null);
    if (!user) {
      navigate({ to: "/auth/login" });
      return;
    }
    if (activeEntitlement) {
      navigate({ to: "/my-learning/$courseId", params: { courseId: course.id } });
      return;
    }
    if (existingOrder) {
      navigate({
        to: "/soap-academy/checkout/$orderId",
        params: { orderId: existingOrder.id },
      });
      return;
    }
    setShowEnrollForm(true);
  };

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!customerName.trim() || !customerEmail.trim()) {
      setError("Please confirm your full name and email address before continuing.");
      return;
    }
    setIsCreating(true);
    try {
      const order = await academyService.createCourseOrder({
        courseId: course.id,
        customerName: customerName.trim(),
        customerEmail: customerEmail.trim(),
        customerPhone: customerPhone.trim() || null,
      });
      navigate({ to: "/soap-academy/checkout/$orderId", params: { orderId: order.id } });
    } catch (err: any) {
      setError(
        err?.message ||
          "Could not start enrollment. Please make sure the Academy migration has been applied and try again.",
      );
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <div className="min-h-screen pt-32 pb-28 px-6 lg:px-12 bg-[color:var(--ivory)]">
      <div className="mx-auto max-w-[1240px]">
        <Link
          to="/soap-academy"
          className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--muted-foreground)] hover:text-[color:var(--gold)] transition-colors mb-8"
        >
          <ArrowLeft size={14} /> Back to Soap Academy
        </Link>

        <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          {/* LEFT: COVER + CURRICULUM */}
          <div className="lg:col-span-7 space-y-10 min-w-0">
            <div className="relative aspect-[16/10] rounded-3xl overflow-hidden border border-[color:var(--border)] bg-[color:var(--cream)] shadow-sm">
              <img src={coverImage} alt={course.title} className="w-full h-full object-cover" />
              <div className="absolute top-4 left-4 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[color:var(--ivory)]/95 text-[color:var(--foreground)] text-[11px] font-semibold uppercase tracking-[0.12em]">
                {isVideo ? <PlayCircle size={14} /> : <FileText size={14} />}
                {isVideo ? "Video Course" : "PDF Course"}
              </div>
            </div>

            <section className="space-y-4">
              <h2 className="text-display text-2xl sm:text-3xl">About this course</h2>
              <p className="text-base leading-relaxed text-[color:var(--muted-foreground)]">
                {course.description}
              </p>
            </section>

            {course.learning_outcomes?.length > 0 && (
              <section className="rounded-2xl border border-[color:var(--border)] bg-[color:var(--background)] p-6 sm:p-8 space-y-4">
                <h2 className="text-display text-2xl">Learning outcomes</h2>
                <ul className="space-y-3">
                  {course.learning_outcomes.map((item, i) => (
                    <li key={i} className="flex items-start gap-3 text-sm">
                      <Check size={17} className="text-[color:var(--forest)] shrink-0 mt-0.5" />
                      <span className="text-[color:var(--foreground)]/90">{item}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {course.benefits?.length > 0 && (
              <section className="rounded-2xl border border-[color:var(--border)] bg-[color:var(--cream)]/40 p-6 sm:p-8 space-y-4">
                <h2 className="text-display text-2xl">Included benefits</h2>
                <ul className="grid sm:grid-cols-2 gap-3">
                  {course.benefits.map((b, i) => (
                    <li key={i} className="flex items-start gap-2.5 text-sm">
                      <ShieldCheck size={16} className="text-[color:var(--gold)] shrink-0 mt-0.5" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* CURRICULUM / MODULES */}
            <section className="space-y-4">
              <div className="flex items-center justify-between gap-4">
                <h2 className="text-display text-2xl sm:text-3xl">Course curriculum</h2>
                <span className="text-xs uppercase tracking-[0.14em] text-[color:var(--muted-foreground)]">
                  {modules.length > 0 ? `${modules.length} module${modules.length > 1 ? "s" : ""}` : "Publishing soon"}
                </span>
              </div>

              {modules.length === 0 && isVideo ? (
                <div className="space-y-2.5">
                  <p className="text-xs text-[color:var(--muted-foreground)] mb-3">
                    7-day sequential curriculum — each day unlocks after the previous day is verified
                    complete. Video files are uploaded and managed directly in Admin Course Content.
                  </p>
                  {SEVEN_DAY_VIDEO_CURRICULUM.map((item) => (
                    <div
                      key={item.day}
                      className="rounded-2xl border border-[color:var(--border)] bg-[color:var(--background)] px-5 py-4 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-8 h-8 rounded-lg bg-[color:var(--cream)] border border-[color:var(--border)] flex items-center justify-center text-xs font-semibold text-[color:var(--gold)] shrink-0">
                          0{item.day}
                        </span>
                        <span className="text-sm font-medium text-[color:var(--foreground)] truncate">
                          {item.title}
                        </span>
                      </div>
                      <Lock size={14} className="text-[color:var(--muted-foreground)] shrink-0" />
                    </div>
                  ))}
                </div>
              ) : modules.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[color:var(--border)] bg-[color:var(--background)] p-8 text-center space-y-2">
                  <BookOpen size={24} className="mx-auto text-[color:var(--gold)]" strokeWidth={1.5} />
                  <h3 className="font-semibold text-sm text-[color:var(--foreground)]">
                    Curriculum materials are managed inside Admin CMS
                  </h3>
                  <p className="text-xs text-[color:var(--muted-foreground)] max-w-md mx-auto leading-relaxed">
                    No lessons or durations are invented here. As soon as Leno-Raa uploads and
                    publishes modules and PDF resources, they appear here automatically for students.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {modules.map((mod, idx) => {
                    const modPreviews = previewLessons.filter((l) => l.module_id === mod.id);
                    return (
                      <div
                        key={mod.id}
                        className="rounded-2xl border border-[color:var(--border)] bg-[color:var(--background)] p-5"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[color:var(--gold)]">
                              Module {idx + 1}
                            </div>
                            <h3 className="text-base font-semibold mt-1">{mod.title}</h3>
                            {mod.description && (
                              <p className="text-xs text-[color:var(--muted-foreground)] mt-1">
                                {mod.description}
                              </p>
                            )}
                          </div>
                          <Lock size={15} className="text-[color:var(--muted-foreground)] shrink-0 mt-1" />
                        </div>
                        {modPreviews.length > 0 && (
                          <ul className="mt-4 pt-3 border-t border-[color:var(--border)]/60 space-y-2">
                            {modPreviews.map((l) => (
                              <li
                                key={l.id}
                                className="flex items-center justify-between text-xs text-[color:var(--foreground)]/85"
                              >
                                <span className="inline-flex items-center gap-2">
                                  {l.lesson_type === "video" ? (
                                    <PlayCircle size={14} className="text-[color:var(--gold)]" />
                                  ) : (
                                    <FileText size={14} className="text-[color:var(--gold)]" />
                                  )}
                                  {l.title}
                                </span>
                                <span className="uppercase tracking-wider text-[10px] text-[color:var(--forest)] font-semibold">
                                  Preview
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          {/* RIGHT: ENROLLMENT CARD */}
          <aside className="lg:col-span-5 lg:sticky lg:top-28">
            <div className="rounded-3xl border border-[color:var(--border)] bg-[color:var(--background)] p-7 sm:p-8 shadow-sm space-y-6">
              <div>
                <div className="text-eyebrow text-[color:var(--gold)]">
                  {isVideo ? "Video-Based Course" : "Digital PDF Course"}
                </div>
                <h1 className="text-display text-3xl sm:text-4xl mt-2 leading-tight">
                  {course.title}
                </h1>
                {course.subtitle && (
                  <p className="mt-2 text-sm text-[color:var(--muted-foreground)]">
                    {course.subtitle}
                  </p>
                )}
              </div>

              <div className="flex items-baseline justify-between border-y border-[color:var(--border)] py-5">
                <div>
                  <span className="text-3xl font-semibold text-[color:var(--foreground)] tabular-nums">
                    {formatAcademyPrice(course.price)}
                  </span>
                  <span className="ml-2 text-xs uppercase tracking-[0.12em] text-[color:var(--muted-foreground)]">
                    One-time fee
                  </span>
                </div>
                {course.duration_label && (
                  <span className="text-xs font-medium text-[color:var(--muted-foreground)]">
                    {course.duration_label}
                  </span>
                )}
              </div>

              {activeEntitlement ? (
                <div className="space-y-4">
                  <div className="rounded-2xl bg-[color:var(--forest)]/10 border border-[color:var(--forest)]/20 p-4 text-sm text-[color:var(--forest)]">
                    Your course is active! Continue learning inside your private student dashboard.
                  </div>
                  <Link
                    to="/my-learning/$courseId"
                    params={{ courseId: course.id }}
                    className="btn-lux w-full"
                  >
                    <GraduationCap size={16} /> Open My Learning
                  </Link>
                </div>
              ) : existingOrder ? (
                <div className="space-y-4">
                  <div className="rounded-2xl bg-[color:var(--gold)]/10 border border-[color:var(--gold)]/30 p-4 text-sm text-[color:var(--foreground)]">
                    {existingOrder.payment_status === "submitted"
                      ? "Your payment has been submitted and is currently under verification."
                      : `You have an awaiting enrollment order (${existingOrder.order_number}).`}
                  </div>
                  <Link
                    to="/soap-academy/checkout/$orderId"
                    params={{ orderId: existingOrder.id }}
                    className="btn-lux w-full"
                  >
                    {existingOrder.payment_status === "submitted"
                      ? "View Verification Status"
                      : "Continue to UPI Payment"}
                    <ArrowRight size={15} />
                  </Link>
                </div>
              ) : showEnrollForm ? (
                <form onSubmit={handleCreateOrder} className="space-y-4">
                  <div className="text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--muted-foreground)]">
                    Confirm Enrollment Profile
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1.5">Full Name *</label>
                    <input
                      type="text"
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Your full name"
                      className="w-full rounded-xl border border-[color:var(--border)] bg-[color:var(--ivory)]/50 px-4 py-2.5 text-sm outline-none focus:border-[color:var(--gold)]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1.5">Email Address *</label>
                    <input
                      type="email"
                      required
                      value={customerEmail}
                      onChange={(e) => setCustomerEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full rounded-xl border border-[color:var(--border)] bg-[color:var(--ivory)]/50 px-4 py-2.5 text-sm outline-none focus:border-[color:var(--gold)]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1.5">Mobile Number</label>
                    <input
                      type="tel"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="+91 98765 43210"
                      className="w-full rounded-xl border border-[color:var(--border)] bg-[color:var(--ivory)]/50 px-4 py-2.5 text-sm outline-none focus:border-[color:var(--gold)]"
                    />
                  </div>

                  {error && (
                    <div className="flex items-start gap-2 rounded-xl bg-red-500/10 border border-red-500/20 p-3 text-xs text-red-700">
                      <AlertCircle size={15} className="shrink-0 mt-0.5" />
                      <span>{error}</span>
                    </div>
                  )}

                  <div className="flex gap-2.5 pt-1">
                    <button type="submit" disabled={isCreating} className="btn-lux flex-1">
                      {isCreating ? "Creating order..." : "Proceed to UPI QR"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowEnrollForm(false)}
                      className="btn-ghost-lux"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              ) : (
                <div className="space-y-3">
                  <button type="button" onClick={handleEnrollClick} className="btn-lux w-full">
                    {user ? "Enroll Now" : "Sign In to Enroll"} <ArrowRight size={15} />
                  </button>
                  {!user && (
                    <p className="text-center text-xs text-[color:var(--muted-foreground)]">
                      Use your existing Leno-Raa email or Google account.
                    </p>
                  )}
                </div>
              )}

              <ul className="space-y-2.5 pt-2 text-xs text-[color:var(--muted-foreground)] border-t border-[color:var(--border)]">
                <li className="flex items-center gap-2">
                  <ShieldCheck size={14} className="text-[color:var(--gold)] shrink-0" />
                  Course price verified strictly on the server
                </li>
                <li className="flex items-center gap-2">
                  <Lock size={14} className="text-[color:var(--gold)] shrink-0" />
                  Access activates only after admin payment approval
                </li>
                <li className="flex items-center gap-2">
                  <GraduationCap size={14} className="text-[color:var(--gold)] shrink-0" />
                  Separate entitlement — grants access to this course only
                </li>
              </ul>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
