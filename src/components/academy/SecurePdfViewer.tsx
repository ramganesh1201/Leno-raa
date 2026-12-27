import { useEffect, useRef, useState } from "react";
import { AlertCircle, ChevronLeft, ChevronRight, Lock, Loader2, ShieldCheck, ZoomIn, ZoomOut } from "lucide-react";
import { supabase } from "@/lib/supabase";

/**
 * Secure in-browser PDF.js viewer rendering onto HTML5 <canvas>:
 * - Fetches PDF bytes strictly via authenticated server proxy (/api/academy/pdf-stream)
 * - NEVER exposes raw Supabase storage paths or public/permanent signed URLs
 * - NO visible Download button, NO visible Print button
 * - Disables casual context-menu & save/print shortcuts inside the reader
 *
 * NOTE: Hiding browser download/print controls prevents casual downloading;
 * no browser-based viewer can mathematically prevent screenshots or screen capture.
 */
export function SecurePdfViewer({
  courseId,
  lessonId,
  title,
}: {
  courseId: string;
  lessonId?: string | null;
  title: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [pdfDoc, setPdfDoc] = useState<any>(null);
  const [numPages, setNumPages] = useState(0);
  const [pageNum, setPageNum] = useState(1);
  const [scale, setScale] = useState(1.25);
  const [loading, setLoading] = useState(true);
  const [rendering, setRendering] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let loadedDoc: any = null;

    async function loadSecurePdf() {
      setLoading(true);
      setError(null);
      setPdfDoc(null);
      setPageNum(1);

      try {
        const { data: sessionRes } = await supabase.auth.getSession();
        const accessToken = sessionRes?.session?.access_token;
        if (!accessToken) {
          throw new Error("Please sign in to read this course PDF.");
        }

        const res = await fetch("/api/academy/pdf-stream", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({ courseId, lessonId: lessonId || null }),
        });

        if (!res.ok) {
          const payload = await res.json().catch(() => ({}));
          throw new Error(
            payload?.error ||
              (res.status === 403
                ? "You do not have an active verified entitlement for this PDF course."
                : res.status === 404
                  ? "No PDF document has been uploaded for this course yet."
                  : `Unable to load course PDF (HTTP ${res.status}).`),
          );
        }

        const arrayBuffer = await res.arrayBuffer();
        const pdfjsLib = await import("pdfjs-dist");
        // Configure bundled worker URL for Vite cleanly
        if (typeof window !== "undefined" && !pdfjsLib.GlobalWorkerOptions.workerSrc) {
          const workerMod = await import("pdfjs-dist/build/pdf.worker.mjs?url");
          pdfjsLib.GlobalWorkerOptions.workerSrc = workerMod.default;
        }

        const task = pdfjsLib.getDocument({
          data: new Uint8Array(arrayBuffer),
          disableAutoFetch: true,
          disableStream: false,
        });
        loadedDoc = await task.promise;

        if (!cancelled) {
          setPdfDoc(loadedDoc);
          setNumPages(loadedDoc.numPages);
        }
      } catch (err: any) {
        if (!cancelled) {
          setError(err?.message || "Could not open protected PDF reader.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadSecurePdf();

    return () => {
      cancelled = true;
      if (loadedDoc?.destroy) {
        loadedDoc.destroy().catch(() => {});
      }
    };
  }, [courseId, lessonId]);

  useEffect(() => {
    if (!pdfDoc || !canvasRef.current) return;
    let renderTask: any = null;
    let cancelled = false;

    async function renderPage() {
      setRendering(true);
      try {
        const page = await pdfDoc.getPage(pageNum);
        const viewport = page.getViewport({ scale });
        const canvas = canvasRef.current;
        if (!canvas || cancelled) return;

        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        renderTask = page.render({ canvasContext: ctx, viewport });
        await renderTask.promise;
      } catch (err: any) {
        if (!cancelled && err?.name !== "RenderingCancelledException") {
          setError("Failed to render PDF page. Please try refreshing.");
        }
      } finally {
        if (!cancelled) setRendering(false);
      }
    }

    renderPage();
    return () => {
      cancelled = true;
      if (renderTask?.cancel) renderTask.cancel();
    };
  }, [pdfDoc, pageNum, scale]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && ["s", "p", "u"].includes(e.key.toLowerCase())) {
      e.preventDefault();
    }
  };

  if (loading) {
    return (
      <div className="min-h-[420px] flex flex-col items-center justify-center gap-3 bg-[color:var(--cream)]/40 text-xs uppercase tracking-[0.16em] text-[color:var(--muted-foreground)]">
        <Loader2 size={24} className="animate-spin text-[color:var(--gold)]" />
        Authorizing protected PDF reader…
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-[320px] p-10 flex flex-col items-center justify-center text-center gap-3 bg-red-500/5">
        {error.toLowerCase().includes("entitlement") || error.toLowerCase().includes("forbidden") ? (
          <Lock size={30} className="text-[color:var(--gold)]" />
        ) : (
          <AlertCircle size={30} className="text-red-600" />
        )}
        <h3 className="font-semibold text-sm text-[color:var(--foreground)]">{title}</h3>
        <p className="text-xs text-red-700 max-w-md">{error}</p>
      </div>
    );
  }

  return (
    <div
      className="select-none print:hidden"
      tabIndex={0}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={handleKeyDown}
    >
      {/* Clean toolbar — intentionally NO download button and NO print button */}
      <div className="px-4 sm:px-6 py-3.5 bg-[color:var(--cream)]/60 border-b border-[color:var(--border)] flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-2 text-xs font-semibold text-[color:var(--foreground)]">
          <ShieldCheck size={15} className="text-[color:var(--forest)]" />
          <span className="truncate max-w-[220px] sm:max-w-xs">{title}</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={pageNum <= 1}
            onClick={() => setPageNum((p) => Math.max(1, p - 1))}
            aria-label="Previous page"
            className="p-2 rounded-lg border border-[color:var(--border)] bg-[color:var(--background)] disabled:opacity-40 hover:border-[color:var(--gold)]"
          >
            <ChevronLeft size={14} />
          </button>
          <span className="text-xs font-mono tabular-nums px-2">
            {pageNum} / {numPages}
          </span>
          <button
            type="button"
            disabled={pageNum >= numPages}
            onClick={() => setPageNum((p) => Math.min(numPages, p + 1))}
            aria-label="Next page"
            className="p-2 rounded-lg border border-[color:var(--border)] bg-[color:var(--background)] disabled:opacity-40 hover:border-[color:var(--gold)]"
          >
            <ChevronRight size={14} />
          </button>

          <div className="h-5 w-px bg-[color:var(--border)] mx-1" />

          <button
            type="button"
            onClick={() => setScale((s) => Math.max(0.75, +(s - 0.15).toFixed(2)))}
            aria-label="Zoom out"
            className="p-2 rounded-lg border border-[color:var(--border)] bg-[color:var(--background)] hover:border-[color:var(--gold)]"
          >
            <ZoomOut size={14} />
          </button>
          <span className="text-[11px] font-mono w-10 text-center">{Math.round(scale * 100)}%</span>
          <button
            type="button"
            onClick={() => setScale((s) => Math.min(2.2, +(s + 0.15).toFixed(2)))}
            aria-label="Zoom in"
            className="p-2 rounded-lg border border-[color:var(--border)] bg-[color:var(--background)] hover:border-[color:var(--gold)]"
          >
            <ZoomIn size={14} />
          </button>
        </div>
      </div>

      {/* Canvas Viewport */}
      <div className="relative overflow-auto max-h-[75vh] bg-neutral-200/70 dark:bg-neutral-900 p-4 sm:p-6 flex justify-center">
        {rendering && (
          <div className="pointer-events-none absolute top-4 right-4 z-10 rounded-full bg-black/70 text-white px-3 py-1 text-[10px] flex items-center gap-1.5">
            <Loader2 size={12} className="animate-spin" /> Rendering…
          </div>
        )}
        <canvas
          ref={canvasRef}
          className="shadow-xl bg-white rounded-sm max-w-full h-auto"
        />
      </div>

      <div className="px-5 py-2.5 border-t border-[color:var(--border)] bg-[color:var(--ivory)] text-[11px] text-[color:var(--muted-foreground)] flex items-center justify-between gap-2">
        <span>Private in-portal view · Download and print buttons disabled.</span>
        <span className="hidden sm:inline">Authorized for your account only.</span>
      </div>
    </div>
  );
}
