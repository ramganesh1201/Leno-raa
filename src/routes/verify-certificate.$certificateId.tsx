import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Award, CheckCircle2, ShieldAlert, Search } from "lucide-react";
import { useState } from "react";
import { academyService } from "@/services/academy.service";

export const Route = createFileRoute("/verify-certificate/$certificateId")({
  head: () => ({
    meta: [
      { title: "Verify Certificate — Leno-Raa Soap Academy" },
      {
        name: "description",
        content: "Publicly verify the authenticity of a Leno-Raa Soap Academy completion certificate.",
      },
    ],
  }),
  component: VerifyCertificatePage,
});

function VerifyCertificatePage() {
  const { certificateId } = Route.useParams();
  const [lookupInput, setLookupInput] = useState(certificateId || "");
  const [activeCode, setActiveCode] = useState(certificateId || "");

  const { data, isLoading, error } = useQuery({
    queryKey: ["public_certificate_verify", activeCode],
    queryFn: () => academyService.verifyCertificatePublic(activeCode),
    enabled: Boolean(activeCode.trim()),
  });

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (lookupInput.trim()) setActiveCode(lookupInput.trim());
  };

  return (
    <div className="min-h-screen pt-32 pb-28 px-6 bg-[color:var(--ivory)]">
      <div className="mx-auto max-w-[680px] space-y-8">
        <div className="text-center space-y-3">
          <div className="text-eyebrow text-[color:var(--gold)]">Leno-Raa Soap Academy</div>
          <h1 className="text-display text-3xl sm:text-4xl">Certificate Verification</h1>
          <p className="text-sm text-[color:var(--muted-foreground)]">
            Enter a Certificate ID to confirm its authentic completion record. Only public
            verification details are shown.
          </p>
        </div>

        <form onSubmit={handleSearch} className="flex gap-2">
          <div className="relative flex-1">
            <Search
              size={16}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[color:var(--muted-foreground)]"
            />
            <input
              type="text"
              value={lookupInput}
              onChange={(e) => setLookupInput(e.target.value)}
              placeholder="e.g. LR-CERT-20261227-ABC123"
              className="w-full rounded-xl border border-[color:var(--border)] bg-[color:var(--background)] pl-10 pr-4 py-3 text-sm font-mono outline-none focus:border-[color:var(--gold)]"
            />
          </div>
          <button type="submit" className="btn-lux shrink-0">
            Verify
          </button>
        </form>

        {isLoading ? (
          <div className="rounded-3xl border border-[color:var(--border)] bg-[color:var(--background)] p-10 text-center text-xs uppercase tracking-widest text-[color:var(--muted-foreground)]">
            Verifying certificate record...
          </div>
        ) : error ? (
          <div className="rounded-3xl border border-red-500/20 bg-red-500/5 p-8 text-center text-sm text-red-700">
            Unable to verify right now. Please ensure the Academy upgrade migration has been applied.
          </div>
        ) : data?.found ? (
          <div
            className={`rounded-3xl border-2 bg-[color:var(--background)] p-8 sm:p-10 space-y-6 text-center shadow-sm ${
              data.status === "revoked" ? "border-red-400/50" : "border-[color:var(--forest)]/35"
            }`}
          >
            {data.status === "revoked" ? (
              <ShieldAlert size={42} className="mx-auto text-red-600" strokeWidth={1.5} />
            ) : (
              <CheckCircle2 size={42} className="mx-auto text-[color:var(--forest)]" strokeWidth={1.5} />
            )}

            <div className="space-y-1">
              <div
                className={`text-xs font-semibold uppercase tracking-[0.18em] ${
                  data.status === "revoked" ? "text-red-600" : "text-[color:var(--forest)]"
                }`}
              >
                {data.status === "revoked" ? "Certificate Revoked" : "Authentic Certificate"}
              </div>
              <h2 className="text-display text-3xl">{data.student_name}</h2>
              <p className="text-sm text-[color:var(--muted-foreground)]">{data.course_title}</p>
            </div>

            <div className="grid sm:grid-cols-2 gap-4 border-t border-[color:var(--border)] pt-5 text-xs">
              <div>
                <div className="uppercase tracking-[0.14em] text-[color:var(--muted-foreground)]">
                  Certificate ID
                </div>
                <div className="mt-1 font-mono font-semibold text-[color:var(--foreground)]">
                  {data.certificate_code}
                </div>
              </div>
              <div>
                <div className="uppercase tracking-[0.14em] text-[color:var(--muted-foreground)]">
                  Completion Date
                </div>
                <div className="mt-1 font-semibold text-[color:var(--foreground)]">
                  {data.completion_date
                    ? new Date(data.completion_date).toLocaleDateString("en-IN", {
                        day: "numeric",
                        month: "long",
                        year: "numeric",
                      })
                    : "—"}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-3xl border border-dashed border-[color:var(--border)] bg-[color:var(--background)] p-10 text-center space-y-3">
            <Award size={36} className="mx-auto text-[color:var(--muted-foreground)] opacity-50" />
            <h2 className="text-display text-2xl">Certificate Not Found</h2>
            <p className="text-xs text-[color:var(--muted-foreground)]">
              No certificate matches <span className="font-mono">{activeCode}</span>. Please double
              check the Certificate ID.
            </p>
          </div>
        )}

        <div className="text-center">
          <Link to="/soap-academy" className="btn-ghost-lux">
            Explore Leno-Raa Soap Academy
          </Link>
        </div>
      </div>
    </div>
  );
}
