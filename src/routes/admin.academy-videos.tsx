import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  Film,
  Loader2,
  Save,
  Send,
  ShieldAlert,
  ShieldCheck,
  X,
} from "lucide-react";
import { academyKeys, useAdminAcademyOverview } from "@/hooks/useAcademy";
import { academyService } from "@/services/academy.service";
import {
  buildProviderEmbedUrl,
  GOOGLE_DRIVE_COMPATIBILITY_WARNING,
  parseVideoInput,
  type VideoProvider,
} from "@/lib/videoProviders";
import { formatDurationSeconds, type CourseLesson } from "@/lib/academy";
import { toast } from "sonner";

export const Route = createFileRoute("/admin/academy-videos")({
  head: () => ({ meta: [{ title: "Video Management — Lenoraa Admin" }] }),
  component: AdminAcademyVideosPage,
});

interface LessonDraft {
  title: string;
  description: string;
  provider: VideoProvider;
  input: string;
  durationSeconds: number | null;
}

function AdminAcademyVideosPage() {
  const queryClient = useQueryClient();
  const { data: overview, error: overviewError } = useAdminAcademyOverview();
  const videoCourse = (overview?.courses || []).find((c) => c.course_type === "video");

  const { data: content, refetch, isLoading } = useQuery({
    queryKey: academyKeys.adminContent(videoCourse?.id || ""),
    queryFn: () => academyService.getAdminCourseContent(videoCourse!.id),
    enabled: Boolean(videoCourse?.id),
  });

  const lessons = (content?.lessons || []).sort(
    (a, b) => (a.day_number ?? a.sort_order) - (b.day_number ?? b.sort_order),
  );

  const [drafts, setDrafts] = useState<Record<string, LessonDraft>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [previewLesson, setPreviewLesson] = useState<CourseLesson | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!content?.lessons) return;
    const map: Record<string, LessonDraft> = {};
    content.lessons.forEach((l) => {
      map[l.id] = {
        title: l.title,
        description: l.description || "",
        provider: l.video_provider || "google_drive",
        input: l.provider_url || l.provider_asset_id || l.storage_path || "",
        durationSeconds: l.duration_seconds ?? null,
      };
    });
    setDrafts(map);
  }, [content?.lessons]);

  const updateDraft = (lessonId: string, patch: Partial<LessonDraft>) => {
    setDrafts((prev) => ({
      ...prev,
      [lessonId]: { ...prev[lessonId], ...patch },
    }));
  };

  const handleValidateAndSave = async (lesson: CourseLesson, publish: boolean) => {
    const draft = drafts[lesson.id];
    if (!draft) return;

    const clientCheck = parseVideoInput(draft.provider, draft.input);
    if (!clientCheck.valid || !clientCheck.assetId) {
      toast.error(clientCheck.error || "Invalid video URL or asset identifier.");
      return;
    }

    setBusyId(lesson.id);
    try {
      // NEVER swallow server API errors — surface exact root cause to admin!
      const validation = await academyService.validateLessonVideo({
        provider: draft.provider,
        input: draft.input,
      });

      if (validation.status === "error" || !validation.valid) {
        await academyService.updateLessonVideoConfig(lesson.id, {
          title: draft.title.trim(),
          description: draft.description.trim(),
          video_provider: draft.provider,
          provider_asset_id: null,
          provider_url: draft.input.trim(),
          video_validation_status: "error",
          video_validation_message: validation.message,
          apiChecked: validation.apiChecked,
          is_published: false,
        });
        toast.error(validation.message);
        await refetch();
        return;
      }

      // Strictly block publishing when unverified (missing API credentials)
      if (publish && validation.status === "unverified") {
        await academyService.updateLessonVideoConfig(lesson.id, {
          title: draft.title.trim(),
          description: draft.description.trim(),
          video_provider: draft.provider,
          provider_asset_id: validation.assetId || clientCheck.assetId,
          provider_url: draft.input.trim(),
          duration_seconds: validation.durationSeconds ?? draft.durationSeconds,
          video_validation_status: "unverified",
          video_validation_message: validation.message,
          apiChecked: false,
          is_published: false,
        });
        toast.error(
          "Saved as Draft (UNVERIFIED). Configure server provider API credentials before publishing.",
        );
        await refetch();
        return;
      }

      // Processing Cloudflare video cannot be published until readyToStream === true
      if (publish && !validation.verified) {
        await academyService.updateLessonVideoConfig(lesson.id, {
          title: draft.title.trim(),
          description: draft.description.trim(),
          video_provider: draft.provider,
          provider_asset_id: validation.assetId || clientCheck.assetId,
          provider_url: draft.input.trim(),
          duration_seconds: validation.durationSeconds ?? draft.durationSeconds,
          video_validation_status: validation.status,
          video_validation_message: validation.message,
          apiChecked: validation.apiChecked,
          is_published: false,
        });
        toast.error(validation.message);
        await refetch();
        return;
      }

      await academyService.updateLessonVideoConfig(lesson.id, {
        title: draft.title.trim(),
        description: draft.description.trim(),
        video_provider: draft.provider,
        provider_asset_id: validation.assetId || clientCheck.assetId,
        provider_url: draft.input.trim(),
        duration_seconds: validation.durationSeconds ?? draft.durationSeconds,
        video_validation_status: validation.status,
        video_validation_message: validation.message,
        apiChecked: validation.apiChecked,
        is_published: publish ? true : false,
      });

      toast.success(
        publish
          ? `${draft.title} verified and published!`
          : `${draft.title} saved as draft (${validation.status}).`,
      );
      await refetch();
      queryClient.invalidateQueries({ queryKey: academyKeys.courses });
    } catch (err: any) {
      toast.error(err?.message || "Publishing request failed.");
    } finally {
      setBusyId(null);
    }
  };

  const handlePreview = async (lesson: CourseLesson) => {
    const draft = drafts[lesson.id];
    const provider = draft?.provider || lesson.video_provider || "google_drive";
    const parsed = parseVideoInput(provider, draft?.input || lesson.provider_asset_id || "");

    if (provider === "supabase_private" && lesson.storage_path) {
      try {
        const signed = await academyService.getSignedCourseMediaUrl(lesson.storage_path);
        setPreviewLesson(lesson);
        setPreviewUrl(signed);
      } catch (err: any) {
        toast.error(err?.message || "Could not load signed preview.");
      }
      return;
    }

    const url = parsed.embedUrl || buildProviderEmbedUrl(provider, lesson.provider_asset_id);
    if (!url) {
      toast.error(parsed.error || "Paste a valid Google Drive or Cloudflare Stream link first.");
      return;
    }
    setPreviewLesson(lesson);
    setPreviewUrl(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Link
            to="/admin/academy"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-500 hover:text-neutral-900 dark:hover:text-white mb-2"
          >
            <ArrowLeft size={14} /> Back to Academy
          </Link>
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-neutral-900 dark:text-white">
            Video Management (Day 1 – Day 7)
          </h1>
          <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-1">
            Strictly distinguishes <strong>Verified</strong>, <strong>Unverified</strong> (missing
            server API keys), and <strong>Error</strong> states. Unverified or invalid videos cannot
            be published.
          </p>
        </div>
        <Link
          to="/admin/academy-content"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-sm font-medium hover:bg-neutral-50 dark:hover:bg-neutral-800 shrink-0"
        >
          Modules & PDF CMS
        </Link>
      </div>

      {/* Honest Provider Warning Banner */}
      <div className="rounded-2xl border border-amber-300/70 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-950/30 p-4 flex items-start gap-3 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
        <AlertTriangle size={18} className="shrink-0 mt-0.5 text-amber-600" />
        <div>
          <strong>Production Security Note:</strong> {GOOGLE_DRIVE_COMPATIBILITY_WARNING} To verify
          Google Drive links server-side, set <code className="font-mono">GOOGLE_DRIVE_API_KEY</code>.
          For signed paid-course streaming, configure{" "}
          <code className="font-mono">CLOUDFLARE_ACCOUNT_ID</code>,{" "}
          <code className="font-mono">CLOUDFLARE_STREAM_API_TOKEN</code>,{" "}
          <code className="font-mono">CLOUDFLARE_STREAM_SIGNING_KEY_ID</code>, and{" "}
          <code className="font-mono">CLOUDFLARE_STREAM_SIGNING_KEY</code>.
        </div>
      </div>

      {overviewError && (
        <div className="rounded-2xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/30 p-4 text-sm text-red-700 dark:text-red-300">
          Database error: {(overviewError as Error).message}
        </div>
      )}

      {isLoading ? (
        <div className="p-10 text-center text-sm text-neutral-500 flex items-center justify-center gap-2">
          <Loader2 size={18} className="animate-spin" /> Loading 7-day lessons…
        </div>
      ) : lessons.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-neutral-300 dark:border-neutral-700 p-10 text-center space-y-3 bg-white dark:bg-neutral-900">
          <Film size={32} className="mx-auto text-neutral-400" />
          <div className="font-semibold text-sm">No video lessons seeded yet</div>
          <p className="text-xs text-neutral-500 max-w-md mx-auto">
            Click <strong>Seed 7-Day Video Curriculum</strong> inside Course Content CMS to create
            Day 1 through Day 7 records.
          </p>
          <Link
            to="/admin/academy-content"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 text-xs font-semibold"
          >
            Go to Course Content CMS
          </Link>
        </div>
      ) : (
        <div className="space-y-5">
          {lessons.map((lesson) => {
            const draft = drafts[lesson.id];
            if (!draft) return null;
            const status = lesson.video_validation_status || "unconfigured";
            const statusCls =
              status === "valid"
                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                : status === "warning"
                  ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                  : status === "unverified"
                    ? "bg-sky-500/15 text-sky-700 dark:text-sky-300"
                    : status === "error"
                      ? "bg-red-500/15 text-red-700 dark:text-red-300"
                      : "bg-neutral-200 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300";
            const statusLabel =
              status === "valid"
                ? "Verified"
                : status === "warning"
                  ? "Verified (Caveat)"
                  : status === "unverified"
                    ? "Unverified"
                    : status === "error"
                      ? "Failed"
                      : "Unconfigured";
            const dur = formatDurationSeconds(lesson.duration_seconds);

            return (
              <div
                key={lesson.id}
                className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 sm:p-6 space-y-4 shadow-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center font-serif font-bold text-base shrink-0">
                      {lesson.day_number ?? lesson.sort_order}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${statusCls}`}>
                          {statusLabel}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            lesson.is_published
                              ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                              : "bg-neutral-200 dark:bg-neutral-800 text-neutral-500"
                          }`}
                        >
                          {lesson.is_published ? "Published" : "Draft"}
                        </span>
                        {dur && <span className="text-xs font-mono text-neutral-500">{dur}</span>}
                      </div>
                      <div className="text-[11px] text-neutral-400 mt-1">
                        {lesson.video_last_validated_at
                          ? `Last API-verified ${new Date(lesson.video_last_validated_at).toLocaleString("en-IN")}`
                          : "Not yet API-verified"}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="grid md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-neutral-500 mb-1">
                      Lesson Title
                    </label>
                    <input
                      type="text"
                      value={draft.title}
                      onChange={(e) => updateDraft(lesson.id, { title: e.target.value })}
                      className="w-full rounded-xl border border-neutral-200 dark:border-neutral-700 bg-transparent px-3.5 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-500 mb-1">
                      Video Provider
                    </label>
                    <select
                      value={draft.provider}
                      onChange={(e) =>
                        updateDraft(lesson.id, { provider: e.target.value as VideoProvider })
                      }
                      className="w-full rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3.5 py-2 text-sm"
                    >
                      <option value="cloudflare_stream">Cloudflare Stream (Recommended — Signed CDN)</option>
                      <option value="google_drive">Google Drive (Compatibility Mode)</option>
                      <option value="supabase_private">Supabase Private Storage</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-neutral-500 mb-1">
                    {draft.provider === "google_drive"
                      ? "Google Drive Video Link or File ID"
                      : draft.provider === "cloudflare_stream"
                        ? "Cloudflare Stream UID (32 hex chars) or URL"
                        : "Supabase Private Storage Path"}
                  </label>
                  <input
                    type="text"
                    value={draft.input}
                    onChange={(e) => updateDraft(lesson.id, { input: e.target.value })}
                    placeholder={
                      draft.provider === "google_drive"
                        ? "https://drive.google.com/file/d/YOUR_FILE_ID/view?usp=sharing"
                        : draft.provider === "cloudflare_stream"
                          ? "e.g. 5d5bc37ffcf54c9b82e996823bffbb81"
                          : "<course_id>/lesson.mp4"
                    }
                    className="w-full rounded-xl border border-neutral-200 dark:border-neutral-700 bg-transparent px-3.5 py-2.5 text-sm font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-neutral-500 mb-1">
                    Description
                  </label>
                  <textarea
                    rows={2}
                    value={draft.description}
                    onChange={(e) => updateDraft(lesson.id, { description: e.target.value })}
                    className="w-full rounded-xl border border-neutral-200 dark:border-neutral-700 bg-transparent px-3.5 py-2 text-sm"
                  />
                </div>

                {lesson.video_validation_message && (
                  <div className="rounded-xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700 px-3.5 py-2.5 text-xs text-neutral-600 dark:text-neutral-300 flex items-start gap-2">
                    {status === "valid" ? (
                      <CheckCircle2 size={14} className="text-emerald-600 shrink-0 mt-0.5" />
                    ) : status === "error" ? (
                      <AlertCircle size={14} className="text-red-600 shrink-0 mt-0.5" />
                    ) : status === "unverified" ? (
                      <ShieldAlert size={14} className="text-sky-600 shrink-0 mt-0.5" />
                    ) : (
                      <ShieldCheck size={14} className="text-amber-600 shrink-0 mt-0.5" />
                    )}
                    <span>{lesson.video_validation_message}</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-neutral-100 dark:border-neutral-800">
                  <button
                    type="button"
                    onClick={() => handlePreview(lesson)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-neutral-200 dark:border-neutral-700 text-xs font-medium hover:bg-neutral-50 dark:hover:bg-neutral-800"
                  >
                    <Eye size={14} /> Preview
                  </button>
                  <button
                    type="button"
                    disabled={busyId === lesson.id}
                    onClick={() => handleValidateAndSave(lesson, false)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 text-xs font-semibold hover:bg-neutral-50 dark:hover:bg-neutral-800 disabled:opacity-50"
                  >
                    {busyId === lesson.id ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : (
                      <Save size={14} />
                    )}
                    Save as Draft
                  </button>
                  <button
                    type="button"
                    disabled={busyId === lesson.id}
                    onClick={() => handleValidateAndSave(lesson, true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 text-xs font-semibold hover:opacity-90 disabled:opacity-50"
                  >
                    {busyId === lesson.id ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : (
                      <Send size={14} />
                    )}
                    Verify & Publish
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Preview Modal */}
      {previewLesson && previewUrl && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl max-w-4xl w-full overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-neutral-200 dark:border-neutral-800">
              <div className="font-semibold text-sm truncate">Preview: {previewLesson.title}</div>
              <button
                type="button"
                onClick={() => {
                  setPreviewLesson(null);
                  setPreviewUrl(null);
                }}
                className="p-1.5 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800"
              >
                <X size={18} />
              </button>
            </div>
            <div className="bg-black aspect-video">
              {previewLesson.video_provider === "supabase_private" ? (
                <video src={previewUrl} controls className="w-full h-full" />
              ) : (
                <iframe
                  src={previewUrl}
                  title={previewLesson.title}
                  allow="autoplay; fullscreen; encrypted-media"
                  allowFullScreen
                  className="w-full h-full border-0"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
