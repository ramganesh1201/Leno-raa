import { Award, CheckCircle2, Printer, ShieldAlert, ExternalLink } from "lucide-react";
import { Link } from "@tanstack/react-router";
import type { CourseCertificate } from "@/lib/academy";

export function CertificateCard({
  certificate,
  showActions = true,
}: {
  certificate: CourseCertificate;
  showActions?: boolean;
}) {
  const verifyUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/verify-certificate/${certificate.certificate_code}`
      : `/verify-certificate/${certificate.certificate_code}`;

  const isRevoked = certificate.status === "revoked";

  return (
    <div className="space-y-4">
      <div
        className={`relative rounded-2xl border-2 bg-[#faf7f2] text-[#1f1a14] p-8 sm:p-12 shadow-sm print:shadow-none print:rounded-none print:border-[#b59352] print:m-0 ${
          isRevoked ? "border-red-400/60 opacity-90" : "border-[#b59352]/70"
        }`}
      >
        {/* Subtle inner hairline frame */}
        <div className="border border-[#b59352]/35 rounded-xl p-6 sm:p-10 text-center space-y-5">
          <div className="flex flex-col items-center gap-2">
            <div className="w-12 h-12 rounded-full bg-[#1f3328] text-[#d8ba7e] flex items-center justify-center">
              <Award size={24} strokeWidth={1.5} />
            </div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.28em] text-[#8d6e35]">
              Leno-Raa Soap Academy
            </div>
          </div>

          <div className="space-y-1">
            <p className="text-xs uppercase tracking-[0.2em] text-[#6d6256]">
              Certificate of Completion
            </p>
            <h2 className="font-serif text-3xl sm:text-5xl tracking-tight text-[#1f1a14]">
              {certificate.student_name}
            </h2>
          </div>

          <p className="text-sm sm:text-base text-[#564c42] max-w-xl mx-auto leading-relaxed">
            has successfully completed all required lessons of the{" "}
            <strong className="font-semibold text-[#1f1a14]">{certificate.course_title}</strong>{" "}
            offered by Leno-Raa Handmade Soaps.
          </p>

          <div className="pt-4 grid sm:grid-cols-3 gap-4 border-t border-[#b59352]/25 text-xs">
            <div>
              <div className="uppercase tracking-[0.16em] text-[#7c7062]">Completion Date</div>
              <div className="mt-1 font-semibold text-[#1f1a14]">
                {new Date(certificate.completion_date).toLocaleDateString("en-IN", {
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                })}
              </div>
            </div>
            <div>
              <div className="uppercase tracking-[0.16em] text-[#7c7062]">Certificate ID</div>
              <div className="mt-1 font-mono font-semibold text-[#1f1a14]">
                {certificate.certificate_code}
              </div>
            </div>
            <div>
              <div className="uppercase tracking-[0.16em] text-[#7c7062]">Status</div>
              <div
                className={`mt-1 inline-flex items-center gap-1 font-semibold uppercase tracking-wider ${
                  isRevoked ? "text-red-700" : "text-[#1f3328]"
                }`}
              >
                {isRevoked ? <ShieldAlert size={13} /> : <CheckCircle2 size={13} />}
                {isRevoked ? "Revoked" : "Verified"}
              </div>
            </div>
          </div>

          <div className="pt-3 text-[10px] text-[#6d6256] font-mono break-all">
            Verify at: {verifyUrl}
          </div>
        </div>
      </div>

      {showActions && (
        <div className="flex flex-wrap items-center justify-center gap-3 print:hidden">
          {!isRevoked && (
            <button type="button" onClick={() => window.print()} className="btn-lux">
              <Printer size={15} /> Download / Print PDF Certificate
            </button>
          )}
          <Link
            to="/verify-certificate/$certificateId"
            params={{ certificateId: certificate.certificate_code }}
            className="btn-ghost-lux"
          >
            <ExternalLink size={14} /> Public Verification Page
          </Link>
        </div>
      )}
    </div>
  );
}
