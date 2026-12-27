import { useEffect, useRef, useState } from "react";
import { AlertCircle, GraduationCap, Loader2, RefreshCw, ShieldAlert } from "lucide-react";
import { buildProviderEmbedUrl, type VideoProvider } from "@/lib/videoProviders";
import { academyService } from "@/services/academy.service";
import type { CourseLesson } from "@/lib/academy";

export function LessonVideoPlayer({
  courseId,
  lesson,
  signedUrl,
  signedLoading,
  signedError,
  onLoadedMetadata,
  onTimeUpdate,
  onPauseOrEnd,
}: {
  courseId: string;
  lesson: CourseLesson;
  signedUrl: string | null;
  signedLoading: boolean;
  signedError: string | null;
  onLoadedMetadata?: (el: HTMLVideoElement) => void;
  onTimeUpdate?: (currentPos: number) => void;
  onPauseOrEnd?: (currentPos: number) => void;
}) {
  const provider: VideoProvider = lesson.video_provider || "google_drive";
  const [iframeLoading, setIframeLoading] = useState(true);
  const [iframeTimedOut, setIframeTimedOut] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [videoErr, setVideoErr] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const videoRef = useRef<HTMLVideoElement>(null);

  const embedUrl =
    provider === "google_drive" || provider === "cloudflare_stream"
      ? buildProviderEmbedUrl(provider, lesson.provider_asset_id)
      : null;

  useEffect(() => {
    setIframeLoading(true);
    setIframeTimedOut(false);
    setVideoErr(null);

    if (!embedUrl) return;
    const timer = window.setTimeout(() => {
      setIframeTimedOut(true);
      setIframeLoading(false);
      academyService.logPlaybackDiagnostic({
        courseId,
        lessonId: lesson.id,
        provider,
        errorCode: "IFRAME_LOAD_TIMEOUT",
        errorMessage: "Embedded video player took longer than 15s to respond.",
      });
    }, 15_000);

    return () => window.clearTimeout(timer);
  }, [embedUrl, retryKey, courseId, lesson.id, provider]);

  const handleRetry = () => {
    setRetryKey((k) => k + 1);
    setVideoErr(null);
    setIframeTimedOut(false);
    setIframeLoading(true);
  };

  // Case 1: Google Drive or Cloudflare Stream embed
  if (provider === "google_drive" || provider === "cloudflare_stream") {
    if (!embedUrl) {
      return (
        <div className="p-12 sm:p-16 text-center space-y-4 bg-[color:var(--cream)]/30">
          <GraduationCap size={40} className="mx-auto text-[color:var(--gold)]" strokeWidth={1.4} />
          <h2 className="text-display text-2xl sm:text-3xl">{lesson.title}</h2>
          <p className="text-sm text-[color:var(--muted-foreground)] max-w-md mx-auto leading-relaxed">
            No video link has been configured for this lesson yet. Once the Leno-Raa studio adds
            and publishes a validated video in Admin → Academy → Video Management, it will appear
            here.
          </p>
        </div>
      );
    }

    return (
      <div className="space-y-0">
        <div className="relative bg-black aspect-video overflow-hidden">
          {iframeLoading && !iframeTimedOut && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-neutral-950/90 text-white/80 text-xs">
              <Loader2 size={24} className="animate-spin text-[color:var(--gold)]" />
              <span>Loading {provider === "google_drive" ? "Google Drive" : "Cloudflare Stream"} player…</span>
            </div>
          )}

          {iframeTimedOut ? (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-neutral-950 text-white p-6 text-center">
              <AlertCircle size={28} className="text-amber-400" />
              <div className="text-sm font-semibold">Playback took too long to load</div>
              <p className="text-xs text-white/70 max-w-md">
                {provider === "google_drive"
                  ? "Google Drive may be throttling, blocking third-party cookies, or the file permissions may have changed."
                  : "A temporary network interruption occurred while initializing the stream."}
              </p>
              <button
                type="button"
                onClick={handleRetry}
                className="inline-flex items-center gap-2 rounded-xl bg-[color:var(--gold)] px-4 py-2 text-xs font-semibold text-neutral-950 hover:opacity-90"
              >
                <RefreshCw size={14} /> Retry Playback
              </button>
            </div>
          ) : (
            <iframe
              key={`${lesson.id}-${retryKey}`}
              src={embedUrl}
              title={lesson.title}
              loading="lazy"
              allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
              allowFullScreen
              onLoad={() => setIframeLoading(false)}
              className="w-full h-full border-0"
            />
          )}
        </div>

        {provider === "google_drive" && (
          <div className="px-5 py-3 bg-amber-500/8 border-t border-amber-500/20 flex items-start gap-2.5 text-[11px] text-amber-900 dark:text-amber-200">
            <ShieldAlert size={14} className="shrink-0 mt-0.5 text-amber-600" />
            <span>
              Hosted via Google Drive preview. If you notice buffering or cookie prompts on mobile,
              try switching browsers or contact support. Opening this lesson never auto-marks it complete.
            </span>
          </div>
        )}
      </div>
    );
  }

  // Case 2: Supabase Private Storage HTML5 <video>
  if (signedLoading) {
    return (
      <div className="aspect-video flex flex-col items-center justify-center gap-2 bg-[color:var(--cream)]/50 text-xs uppercase tracking-[0.16em] text-[color:var(--muted-foreground)]">
        <Loader2 size={22} className="animate-spin text-[color:var(--gold)]" />
        Authorizing private video stream…
      </div>
    );
  }

  if (signedError || videoErr) {
    return (
      <div className="p-10 text-center space-y-3 bg-red-500/5">
        <AlertCircle size={30} className="mx-auto text-red-600" />
        <h3 className="font-semibold text-sm text-red-700">Playback Error</h3>
        <p className="text-xs text-red-700/90 max-w-md mx-auto">{signedError || videoErr}</p>
        <button type="button" onClick={handleRetry} className="btn-ghost-lux !py-2 !px-4">
          <RefreshCw size={14} /> Retry
        </button>
      </div>
    );
  }

  if (!signedUrl) {
    return (
      <div className="p-12 sm:p-16 text-center space-y-4 bg-[color:var(--cream)]/30">
        <GraduationCap size={40} className="mx-auto text-[color:var(--gold)]" strokeWidth={1.4} />
        <h2 className="text-display text-2xl sm:text-3xl">{lesson.title}</h2>
        <p className="text-sm text-[color:var(--muted-foreground)] max-w-md mx-auto leading-relaxed">
          No private video file is uploaded for this lesson yet.
        </p>
      </div>
    );
  }

  return (
    <div className="bg-black">
      <div className="relative aspect-video">
        {buffering && (
          <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-black/40">
            <Loader2 size={28} className="animate-spin text-white" />
          </div>
        )}
        <video
          ref={videoRef}
          key={`${lesson.id}-${retryKey}`}
          src={signedUrl}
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
            setVideoErr("Could not play this video stream. Please retry or check your connection.");
            academyService.logPlaybackDiagnostic({
              courseId,
              lessonId: lesson.id,
              provider,
              errorCode: "HTML5_VIDEO_ERROR",
              errorMessage: "Browser reported media playback failure.",
            });
          }}
          className="w-full h-full"
        />
      </div>

      <div className="px-4 py-2 bg-neutral-900 text-neutral-300 flex items-center justify-between text-[11px]">
        <span>Private adaptive playback · preload: metadata</span>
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
