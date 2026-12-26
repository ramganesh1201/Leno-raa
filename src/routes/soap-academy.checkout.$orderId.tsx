import { useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Copy,
  GraduationCap,
  ShieldCheck,
  UploadCloud,
  X,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/hooks/useAuth";
import { academyKeys } from "@/hooks/useAcademy";
import { academyService } from "@/services/academy.service";
import {
  formatAcademyPrice,
  validatePaymentScreenshotFile,
  validateUtrReference,
} from "@/lib/academy";

export const Route = createFileRoute("/soap-academy/checkout/$orderId")({
  head: () => ({
    meta: [{ title: "Course Enrollment Payment — Leno-Raa Soap Academy" }],
  }),
  component: CourseCheckoutPage,
});

function CourseCheckoutPage() {
  const { orderId } = Route.useParams();
  const { user, isLoading: isAuthLoading } = useAuth();
  const queryClient = useQueryClient();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [utrReference, setUtrReference] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedMessage, setSubmittedMessage] = useState<string | null>(null);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { data: order, isLoading: isOrderLoading, refetch } = useQuery({
    queryKey: academyKeys.order(orderId),
    queryFn: () => academyService.getMyCourseOrderById(orderId),
    enabled: Boolean(user && orderId),
  });

  const { data: siteSettings, isLoading: isSettingsLoading } = useQuery({
    queryKey: ["siteSettings"],
    queryFn: async () => {
      const { data, error: err } = await supabase.from("site_settings").select("*").single();
      if (err && err.code !== "PGRST116") throw err;
      return data;
    },
  });

  if (isAuthLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center pt-28 text-xs uppercase tracking-[0.18em] text-[color:var(--muted-foreground)]">
        Verifying session...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-[75vh] pt-36 pb-24 px-6 flex items-center justify-center">
        <div className="max-w-md w-full rounded-3xl border border-[color:var(--border)] bg-[color:var(--background)] p-10 text-center space-y-5 shadow-sm">
          <h1 className="text-display text-3xl">Sign in required</h1>
          <p className="text-sm text-[color:var(--muted-foreground)]">
            Please sign in with your Leno-Raa account to view this course checkout and submit
            payment verification.
          </p>
          <Link to="/auth/login" className="btn-lux w-full">
            Sign in to continue
          </Link>
        </div>
      </div>
    );
  }

  if (isOrderLoading || isSettingsLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center pt-28 text-xs uppercase tracking-[0.18em] text-[color:var(--muted-foreground)]">
        Loading enrollment checkout...
      </div>
    );
  }

  if (!order) {
    return (
      <div className="min-h-[75vh] pt-36 pb-24 px-6 flex items-center justify-center">
        <div className="max-w-md w-full rounded-3xl border border-[color:var(--border)] bg-[color:var(--background)] p-10 text-center space-y-5">
          <AlertCircle size={32} className="mx-auto text-[color:var(--gold)]" />
          <h1 className="text-display text-3xl">Course Order Not Found</h1>
          <p className="text-sm text-[color:var(--muted-foreground)]">
            This enrollment order does not exist or belongs to a different account.
          </p>
          <Link to="/soap-academy" className="btn-lux">
            Back to Soap Academy
          </Link>
        </div>
      </div>
    );
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    const selected = e.target.files?.[0] || null;
    const fileErr = validatePaymentScreenshotFile(selected);
    if (fileErr) {
      setError(fileErr);
      return;
    }
    setFile(selected);
    setPreviewUrl(selected ? URL.createObjectURL(selected) : null);
  };

  const handleRemoveFile = () => {
    setFile(null);
    setPreviewUrl(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleCopyUpi = () => {
    if (!siteSettings?.upi_id) return;
    navigator.clipboard.writeText(siteSettings.upi_id);
    setCopiedUpi(true);
    setTimeout(() => setCopiedUpi(false), 1800);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const fileErr = validatePaymentScreenshotFile(file);
    if (fileErr) {
      setError(fileErr);
      return;
    }
    const utrErr = validateUtrReference(utrReference);
    if (utrErr) {
      setError(utrErr);
      return;
    }

    setIsSubmitting(true);
    try {
      await academyService.submitCoursePayment({
        orderId: order.id,
        utrReference: utrReference.trim(),
        screenshotFile: file!,
      });
      setSubmittedMessage(
        "Your payment has been submitted successfully. Your course access will be activated after payment verification.",
      );
      await refetch();
      queryClient.invalidateQueries({ queryKey: academyKeys.myLearning(user.id) });
    } catch (err: any) {
      setError(err?.message || "Failed to submit payment confirmation. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const isSubmitted = order.payment_status === "submitted" || Boolean(submittedMessage);
  const isApproved = order.payment_status === "approved";
  const isRejected = order.payment_status === "rejected";

  return (
    <div className="min-h-screen pt-32 pb-28 px-6 lg:px-12 bg-[color:var(--ivory)]">
      <div className="mx-auto max-w-[960px]">
        <Link
          to="/account/my-learning"
          className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--muted-foreground)] hover:text-[color:var(--gold)] transition-colors mb-6"
        >
          <ArrowLeft size={14} /> My Learning
        </Link>

        <div className="text-center mb-10">
          <div className="text-eyebrow text-[color:var(--gold)]">Soap Academy Checkout</div>
          <h1 className="text-display text-3xl sm:text-4xl mt-2">
            {isApproved
              ? "Enrollment Approved"
              : isSubmitted
                ? "Payment Under Verification"
                : "Complete UPI Payment"}
          </h1>
          <p className="mt-3 text-sm text-[color:var(--muted-foreground)] max-w-lg mx-auto">
            {order.course?.title || "Leno-Raa Soap Academy Course"} · Order{" "}
            <span className="font-mono text-[color:var(--foreground)]">{order.order_number}</span>
          </p>
        </div>

        {/* Status ribbon */}
        <div className="rounded-3xl border border-[color:var(--border)] bg-[color:var(--background)] shadow-sm overflow-hidden">
          <div className="bg-[color:var(--cream)]/70 border-b border-[color:var(--border)] px-6 sm:px-8 py-4 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[11px] uppercase tracking-[0.14em] text-[color:var(--muted-foreground)]">
                Course Order Reference
              </div>
              <div className="font-mono text-sm font-semibold text-[color:var(--foreground)] mt-0.5">
                {order.order_number}
              </div>
            </div>
            <div className="text-right">
              <div className="text-[11px] uppercase tracking-[0.14em] text-[color:var(--muted-foreground)]">
                Exact Payable Amount
              </div>
              <div className="text-2xl font-semibold text-[color:var(--forest)] tabular-nums">
                {formatAcademyPrice(order.amount)}
              </div>
            </div>
          </div>

          {isApproved ? (
            <div className="p-8 sm:p-12 text-center space-y-5">
              <CheckCircle2 size={44} className="mx-auto text-[color:var(--forest)]" />
              <h2 className="text-display text-2xl sm:text-3xl">Your course is now available!</h2>
              <p className="text-sm text-[color:var(--muted-foreground)] max-w-md mx-auto">
                Your payment has been verified and approved by the Leno-Raa team. Start learning
                whenever you are ready.
              </p>
              <Link
                to="/my-learning/$courseId"
                params={{ courseId: order.course_id }}
                className="btn-lux"
              >
                <GraduationCap size={16} /> Start Learning
              </Link>
            </div>
          ) : isSubmitted ? (
            <div className="p-8 sm:p-12 text-center space-y-5">
              <Clock size={44} className="mx-auto text-[color:var(--gold)]" />
              <h2 className="text-display text-2xl sm:text-3xl">Payment Under Verification</h2>
              <p className="text-sm sm:text-base text-[color:var(--foreground)] max-w-lg mx-auto leading-relaxed">
                {submittedMessage ||
                  "Your payment has been submitted successfully. Your course access will be activated after payment verification."}
              </p>
              {order.payments?.[0]?.utr_reference && (
                <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[color:var(--cream)] border border-[color:var(--border)] text-xs font-mono">
                  UTR Reference: {order.payments[0].utr_reference}
                </div>
              )}
              <div className="pt-2 flex flex-wrap justify-center gap-3">
                <Link to="/account/my-learning" className="btn-lux">
                  Go to My Learning
                </Link>
                <Link to="/soap-academy" className="btn-ghost-lux">
                  Back to Academy
                </Link>
              </div>
            </div>
          ) : (
            <div className="p-6 sm:p-10 grid md:grid-cols-2 gap-10">
              {/* Left: Official UPI QR */}
              <div className="flex flex-col items-center justify-center md:border-r border-[color:var(--border)] md:pr-8 pb-8 md:pb-0 border-b md:border-b-0">
                <h2 className="text-display text-xl mb-5">Scan to Pay via UPI</h2>
                <div className="w-56 h-56 rounded-2xl bg-white border border-neutral-200 shadow-sm p-3.5 flex items-center justify-center overflow-hidden mb-5">
                  {siteSettings?.upi_qr_url ? (
                    <img
                      src={siteSettings.upi_qr_url}
                      alt="Leno-Raa Official UPI QR Code"
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <div className="w-full h-full bg-neutral-50 rounded-xl border-2 border-dashed border-neutral-200 flex flex-col items-center justify-center text-center p-4 text-neutral-500">
                      <AlertCircle size={26} className="mb-2 opacity-60" />
                      <span className="text-xs">UPI QR not configured in Admin Settings</span>
                    </div>
                  )}
                </div>

                {siteSettings?.merchant_name && (
                  <p className="text-sm font-semibold text-[color:var(--foreground)] mb-2">
                    {siteSettings.merchant_name}
                  </p>
                )}

                <div className="w-full max-w-[260px] flex items-center justify-between gap-2 bg-[color:var(--cream)] border border-[color:var(--border)] rounded-xl px-4 py-2.5 text-xs">
                  <span className="uppercase tracking-wider text-[color:var(--muted-foreground)] shrink-0">
                    UPI
                  </span>
                  <span className="font-mono font-medium truncate">
                    {siteSettings?.upi_id || "Not configured"}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyUpi}
                    disabled={!siteSettings?.upi_id}
                    className="text-[color:var(--forest)] hover:text-[color:var(--gold)] transition-colors shrink-0 inline-flex items-center gap-1 font-semibold"
                  >
                    <Copy size={13} /> {copiedUpi ? "Copied" : "Copy"}
                  </button>
                </div>

                <p className="mt-4 text-xs text-center text-[color:var(--muted-foreground)] max-w-xs leading-relaxed">
                  Pay exactly <strong>{formatAcademyPrice(order.amount)}</strong> and keep your
                  screenshot and UPI transaction / UTR reference ID ready.
                </p>
              </div>

              {/* Right: Proof submission */}
              <form onSubmit={handleSubmit} className="space-y-5 flex flex-col justify-center">
                {isRejected && (
                  <div className="rounded-xl bg-red-500/10 border border-red-500/20 p-3.5 text-xs text-red-700 space-y-1">
                    <div className="font-semibold">Previous submission rejected</div>
                    <p>
                      {order.rejection_reason ||
                        "Please verify your payment details and submit a clear screenshot."}
                    </p>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--muted-foreground)] mb-2">
                    UPI Transaction / Reference ID *
                  </label>
                  <input
                    required
                    type="text"
                    value={utrReference}
                    onChange={(e) => setUtrReference(e.target.value)}
                    placeholder="e.g. 432198765432"
                    className="w-full rounded-xl border border-[color:var(--border)] bg-[color:var(--ivory)]/60 px-4 py-3 text-sm outline-none focus:border-[color:var(--gold)] font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--muted-foreground)] mb-2">
                    Payment Screenshot *
                  </label>
                  {!previewUrl ? (
                    <div
                      onClick={() => fileInputRef.current?.click()}
                      className="rounded-2xl border-2 border-dashed border-[color:var(--border)] hover:border-[color:var(--gold)] bg-[color:var(--cream)]/30 p-7 text-center cursor-pointer transition-colors"
                    >
                      <UploadCloud
                        size={30}
                        className="mx-auto text-[color:var(--muted-foreground)] mb-2.5"
                      />
                      <p className="text-sm font-medium">Click to upload screenshot</p>
                      <p className="text-xs text-[color:var(--muted-foreground)] mt-1">
                        JPG, PNG, or WebP · Max 8 MB · Stored privately
                      </p>
                    </div>
                  ) : (
                    <div className="relative rounded-2xl overflow-hidden border border-[color:var(--border)] bg-[color:var(--cream)]/40">
                      <img
                        src={previewUrl}
                        alt="Payment screenshot preview"
                        className="w-full max-h-56 object-contain mx-auto"
                      />
                      <button
                        type="button"
                        onClick={handleRemoveFile}
                        aria-label="Remove screenshot"
                        className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-black/65 text-white flex items-center justify-center hover:bg-red-600 transition-colors"
                      >
                        <X size={15} />
                      </button>
                    </div>
                  )}
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </div>

                {error && (
                  <div className="flex items-start gap-2 rounded-xl bg-red-500/10 border border-red-500/20 p-3 text-xs text-red-700">
                    <AlertCircle size={15} className="shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting || !file || !utrReference.trim()}
                  className="btn-lux w-full py-3.5"
                >
                  {isSubmitting ? "Submitting confirmation..." : "Submit Payment Confirmation"}
                </button>

                <p className="flex items-start gap-2 text-[11px] leading-relaxed text-[color:var(--muted-foreground)]">
                  <ShieldCheck size={14} className="text-[color:var(--gold)] shrink-0 mt-0.5" />
                  Screenshot upload does not automatically unlock the course. Admin verification is
                  mandatory before access activates.
                </p>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
