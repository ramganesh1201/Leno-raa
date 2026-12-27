import { useEffect, useRef, useState } from "react";
import { AlertCircle, GraduationCap, Loader2, RefreshCw, ShieldAlert } from "lucide-react";
import { academyService } from "@/services/academy.service";
import type { CourseLesson } from "@/lib/academy";

/**
 * Authorized Multi-Provider Video Player:
 * - Always requests short-lived server-authorized playback via POST /api/academy/playback-token
 *   (verifies authenticated session + active course entitlement + sequential unlock state!)
 * - Never exposes permanent public playback URLs or provider API credentials.
 * - Handles token expiration / refresh, timeouts, retries, and playback diagnostics.
 */
export function LessonVideoPlayer({
  courseId,
  lesson,
  onLoadedMetadata,
  onTimeUpdate,
  onPauseOrEnd,
}: {
  courseId: string;
  lesson: CourseLesson;
  onLoadedMetadata?: (el: HTMLVideoElement) => void;
  onTimeUpdate?: (currentPos: number) => void;
  onPauseOrEnd?: (currentPos: number) => void;
}) {
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [playback, setPlayback] = useState<{
    provider: "google_drive" | "cloudflare_stream" | "supabase_private";
    playbackUrl: string;
    expiresAt: string | null;
    warning?: string;
  } | null>(null);
  const [iframeLoading, setIframeLoading] = useState(true);
  const [iframeTimedOut, setIframeTimedOut] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [videoErr, setVideoErr] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    let cancelled = false;
    let expiryTimer: number | undefined;

    async function authorize() {
      setAuthLoading(true);
      setAuthError(null);
      setPlayback(null);
      setIframeLoading(true);
      setIframeTimedOut(false);
      setVideoErr(null);

      try {
        const tokenRes = await academyService.requestPlaybackToken({
          courseId,
          lessonId: lesson.id,
        });
        if (cancelled) return;
        setPlayback(tokenRes);

        // Auto-notify/refresh before short-lived token expires (refresh 30s early)
        if (tokenRes.expiresAt) {
          const msLeft = new Date(tokenRes.expiresAt).getTime() - Date.now() - 30_000;
          if (msLeft > 5_000) {
            expiryTimer = window.setTimeout(() => {
              if (!cancelled) setRetryKey((k) => k + 1);
            }, msLeft);
          }
        }
      } catch (err: any) {
        if (!cancelled) {
          setAuthError(err?.message || "Could not authorize playback for this lesson.");
          academyService.logPlaybackDiagnostic({
            courseId,
            lessonId: lesson.id,
            provider: lesson.video_provider || "google_drive",
            errorCode: "PLAYBACK_AUTH_FAILED",
            errorMessage: err?.message || "Playback token request denied.",
          });
        }
      } finally {
        if (!cancelled) setAuthLoading(false);
      }
    }

    authorize();
    return () => {
      cancelled = true;
      if (expiryTimer) window.clearTimeout(expiryTimer);
    };
  }, [courseId, lesson.id, lesson.video_provider, retryKey]);

  useEffect(() => {
    if (!playback || playback.provider === "supabase_private") return;
    const timer = window.setTimeout(() => {
      setIframeTimedOut(true);
      setIframeLoading(false);
    }, 15_000);
    return () => window.clearTimeout(timer);
  }, [playback]);

  const handleRetry = () => {
    setRetryKey((k) => k + 1);
  };

  if (authLoading) {
    return (
      <div className="aspect-video flex flex-col items-center justify-center gap-2 bg-[color:var(--cream)]/50 text-xs uppercase tracking-[0.16em] text-[color:var(--muted-foreground)]">
        <Loader2 size={22} className="animate-spin text-[color:var(--gold)]" />
        Authorizing subscriber playback session…
      </div>
    );
  }

  if (authError || !playback) {
    const notConfigured = authError?.toLowerCase().includes("not configured");
    return (
      <div className="p-12 sm:p-16 text-center space-y-4 bg-[color:var(--cream)]/30">
        {notConfigured ? (
          <GraduationCap size={40} className="mx-auto text-[color:var(--gold)]" strokeWidth={1.4} />
        ) : (
          <AlertCircle size={32} className="mx-auto text-red-600" />
        )}
        <h2 className="text-display text-2xl sm:text-3xl">{lesson.title}</h2>
        <p className="text-xs sm:text-sm text-[color:var(--muted-foreground)] max-w-md mx-auto leading-relaxed">
          {authError || "Video playback is not available for this lesson yet."}
        </p>
        {!notConfigured && (
          <button type="button" onClick={handleRetry} className="btn-ghost-lux !py-2 !px-4">
            <RefreshCw size={14} /> Retry Authorization
          </button>
        )}
      </div>
    );
  }

  if (playback.provider === "google_drive" || playback.provider === "cloudflare_stream") {
    return (
      <div className="space-y-0" onContextMenu={(e) => e.preventDefault()}>
        <div className="relative bg-black aspect-video overflow-hidden">
          {iframeLoading && !iframeTimedOut && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-neutral-950/90 text-white/80 text-xs">
              <Loader2 size={24} className="animate-spin text-[color:var(--gold)]" />
              <span>Loading authorized stream…</span>
            </div>
          )}

          {iframeTimedOut ? (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-neutral-950 text-white p-6 text-center">
              <AlertCircle size={28} className="text-amber-400" />
              <div className="text-sm font-semibold">Playback took too long to respond</div>
              <p className="text-xs text-white/70 max-w-md">
                {playback.provider === "google_drive"
                  ? "Google Drive may be throttling, blocking third-party cookies, or file permissions may have changed."
                  : "A temporary network interruption occurred."}
              </p>
              <button
                type="button"
                onClick={handleRetry}
                className="inline-flex items-center gap-2 rounded-xl bg-[color:var(--gold)] px-4 py-2 text-xs font-semibold text-neutral-950 hover:opacity-90"
              >
                <RefreshCw size={14} /> Refresh & Retry
              </button>
            </div>
          ) : (
            <iframe
              key={`${lesson.id}-${retryKey}`}
              src={playback.playbackUrl}
              title={lesson.title}
              loading="lazy"
              allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
              allowFullScreen
              onLoad={() => setIframeLoading(false)}
              className="w-full h-full border-0"
            />
          )}
        </div>

        {playback.provider === "google_drive" && (
          <div className="px-5 py-3 bg-amber-500/8 border-t border-amber-500/20 flex items-start gap-2.5 text-[11px] text-amber-900 dark:text-amber-200">
            <ShieldAlert size={14} className="shrink-0 mt-0.5 text-amber-600" />
            <span>
              Compatibility mode (Google Drive embed). Drive preview cannot provide complete
              download prevention or guaranteed adaptive streaming. Opening a lesson never
              auto-marks it complete.
            </span>
          </div>
        )}
      </div>
    );
  }

  // Supabase private storage HTML5 <video> with short-lived signed URL
  if (videoErr) {
    return (
      <div className="p-10 text-center space-y-3 bg-red-500/5">
        <AlertCircle size={30} className="mx-auto text-red-600" />
        <h3 className="font-semibold text-sm text-red-700">Playback Error</h3>
        <p className="text-xs text-red-700/90 max-w-md mx-auto">{videoErr}</p>
        <button type="button" onClick={handleRetry} className="btn-ghost-lux !py-2 !px-4">
          <RefreshCw size={14} /> Refresh Session & Retry
        </button>
      </div>
    );
  }

  return (
    <div className="bg-black" onContextMenu={(e) => e.preventDefault()}>
      <div className="relative aspect-video">
        {buffering && (
          <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-black/40">
            <Loader2 size={28} className="animate-spin text-white" />
          </div>
        )}
        <video
          ref={videoRef}
          key={`${lesson.id}-${retryKey}`}
          src={playback.playbackUrl}
          preload="metadata"
          controls
          controlsList="nodownload"
          playsInline
          onLoadedMetadata={(e) => {
            e.currentTarget.playbackRate = playbackRate;
            onLoadedMetadata?.(e.currentTarget);
          }}
          onWaiting={() => setBuffering(true)}
          onPlaying={() => setBuffering(false)}
          onTimeUpdate={(e) => onTimeUpdate?.(e.currentTarget.currentTime)}
          onPause={(e) => onPauseOrEnd?.(e.currentTarget.currentTime)}
          onEnded={(e) => onPauseOrEnd?.(e.currentTarget.currentTime)}
          onError={() => {
            setBuffering(false);
            setVideoErr("Playback session expired or network interrupted. Refresh to resume.");
          }}
          className="w-full h-full"
        />
      </div>

      <div className="px-4 py-2 bg-neutral-900 text-neutral-300 flex items-center justify-between text-[11px]">
        <span>Short-lived authorized stream · preload: metadata</span>
        <div className="flex items-center gap-1.5">
          <span>Speed:</span>
          {[0.75, 1, 1.25, 1.5, 2].map((rate) => (
            <button
              key={rate}
              type="button"
              onClick={() => {
                setPlaybackRate(rate);
                if (videoRef.current) videoRef.current.playbackRate = rate;
              }}
              className={`px-2 py-0.5 rounded text-[10px] font-medium ${
                playbackRate === rate
                  ? "bg-[color:var(--gold)] text-neutral-950"
                  : "hover:bg-white/10"
              }`}
            >
              {rate}x
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
