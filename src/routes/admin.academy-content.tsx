import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  FileText,
  PlayCircle,
  Plus,
  Save,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { academyKeys, useAdminAcademyOverview } from "@/hooks/useAcademy";
import { academyService } from "@/services/academy.service";
import { SEVEN_DAY_VIDEO_CURRICULUM, type Course, type CourseLesson } from "@/lib/academy";

export const Route = createFileRoute("/admin/academy-content")({
  head: () => ({ meta: [{ title: "Course Content CMS — Lenoraa Admin" }] }),
  component: AdminAcademyContentPage,
});

function AdminAcademyContentPage() {
  const queryClient = useQueryClient();
  const { data: overview, error: overviewError } = useAdminAcademyOverview();
  const courses = overview?.courses || [];

  const [selectedCourseId, setSelectedCourseId] = useState<string>("");
  const [courseDraft, setCourseDraft] = useState<Partial<Course>>({});
  const [savingCourse, setSavingCourse] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  // Module creation
  const [newModTitle, setNewModTitle] = useState("");
  const [newModDesc, setNewModDesc] = useState("");

  // Lesson creation
  const [newLesModuleId, setNewLesModuleId] = useState("");
  const [newLesTitle, setNewLesTitle] = useState("");
  const [newLesDesc, setNewLesDesc] = useState("");
  const [newLesType, setNewLesType] = useState<"video" | "pdf" | "resource">("video");
  const [newLesDayNumber, setNewLesDayNumber] = useState<string>("");
  const [newLesMinWatch, setNewLesMinWatch] = useState<string>("80");
  const [newLesDuration, setNewLesDuration] = useState<string>("");
  const [newLesSequential, setNewLesSequential] = useState(true);
  const [newLesPreview, setNewLesPreview] = useState(false);
  const [newLesPublished, setNewLesPublished] = useState(false);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [seedingSevenDays, setSeedingSevenDays] = useState(false);

  useEffect(() => {
    if (!selectedCourseId && courses.length > 0) {
      setSelectedCourseId(courses[0].id);
    }
  }, [courses, selectedCourseId]);

  const selectedCourse = courses.find((c) => c.id === selectedCourseId) || null;

  useEffect(() => {
    if (selectedCourse) {
      setCourseDraft({
        title: selectedCourse.title,
        subtitle: selectedCourse.subtitle || "",
        description: selectedCourse.description,
        price: selectedCourse.price,
        cover_image: selectedCourse.cover_image || "",
        duration_label: selectedCourse.duration_label || "",
        pdf_storage_path: selectedCourse.pdf_storage_path || "",
        is_published: selectedCourse.is_published,
      });
      setNewLesType(selectedCourse.course_type === "pdf" ? "pdf" : "video");
    }
  }, [selectedCourse]);

  const { data: content, refetch: refetchContent } = useQuery({
    queryKey: academyKeys.adminContent(selectedCourseId),
    queryFn: () => academyService.getAdminCourseContent(selectedCourseId),
    enabled: Boolean(selectedCourseId),
  });

  const modules = content?.modules || [];
  const lessons = content?.lessons || [];

  useEffect(() => {
    if (modules.length > 0 && !modules.some((m) => m.id === newLesModuleId)) {
      setNewLesModuleId(modules[0].id);
    }
  }, [modules, newLesModuleId]);

  const handleSaveCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourseId) return;
    setSavingCourse(true);
    setFeedback(null);
    try {
      await academyService.updateCourse(selectedCourseId, {
        title: courseDraft.title,
        subtitle: courseDraft.subtitle || null,
        description: courseDraft.description,
        price: Number(courseDraft.price || 0),
        cover_image: courseDraft.cover_image || null,
        duration_label: courseDraft.duration_label || null,
        pdf_storage_path: courseDraft.pdf_storage_path || null,
        is_published: Boolean(courseDraft.is_published),
      });
      await queryClient.invalidateQueries({ queryKey: academyKeys.adminOverview });
      await queryClient.invalidateQueries({ queryKey: academyKeys.courses });
      setFeedback({ type: "ok", msg: "Course details saved." });
    } catch (err: any) {
      setFeedback({ type: "err", msg: err?.message || "Failed to save course details." });
    } finally {
      setSavingCourse(false);
    }
  };

  const handleUploadCoursePdf = async (file: File | undefined) => {
    if (!file || !selectedCourseId) return;
    setUploadingMedia(true);
    setFeedback(null);
    try {
      const storagePath = await academyService.uploadPrivateCourseMedia(selectedCourseId, file);
      setCourseDraft((d) => ({ ...d, pdf_storage_path: storagePath }));
      await academyService.updateCourse(selectedCourseId, { pdf_storage_path: storagePath });
      await queryClient.invalidateQueries({ queryKey: academyKeys.adminOverview });
      setFeedback({ type: "ok", msg: "Course PDF uploaded to private storage and linked." });
    } catch (err: any) {
      setFeedback({ type: "err", msg: err?.message || "PDF upload failed." });
    } finally {
      setUploadingMedia(false);
    }
  };

  const handleCreateModule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourseId || !newModTitle.trim()) return;
    setFeedback(null);
    try {
      await academyService.createModule({
        course_id: selectedCourseId,
        title: newModTitle.trim(),
        description: newModDesc.trim() || undefined,
        sort_order: modules.length + 1,
        is_published: true,
      });
      setNewModTitle("");
      setNewModDesc("");
      await refetchContent();
      setFeedback({ type: "ok", msg: "Module created." });
    } catch (err: any) {
      setFeedback({ type: "err", msg: err?.message || "Could not create module." });
    }
  };

  const handleCreateLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourseId || !newLesModuleId || !newLesTitle.trim()) return;
    setFeedback(null);
    try {
      await academyService.createLesson({
        course_id: selectedCourseId,
        module_id: newLesModuleId,
        title: newLesTitle.trim(),
        description: newLesDesc.trim() || undefined,
        lesson_type: newLesType,
        day_number: newLesDayNumber ? Number(newLesDayNumber) : null,
        min_watch_percentage: Math.max(1, Math.min(100, Number(newLesMinWatch) || 80)),
        duration_seconds: newLesDuration ? Number(newLesDuration) : null,
        require_sequential: newLesSequential,
        is_preview: newLesPreview,
        is_published: newLesPublished,
        sort_order: lessons.filter((l) => l.module_id === newLesModuleId).length + 1,
      });
      setNewLesTitle("");
      setNewLesDesc("");
      setNewLesDayNumber("");
      setNewLesDuration("");
      setNewLesPreview(false);
      setNewLesPublished(false);
      await refetchContent();
      setFeedback({ type: "ok", msg: "Lesson created. Upload media to publish securely." });
    } catch (err: any) {
      setFeedback({ type: "err", msg: err?.message || "Could not create lesson." });
    }
  };

  const handleSeedSevenDayProgram = async () => {
    if (!selectedCourseId) return;
    setSeedingSevenDays(true);
    setFeedback(null);
    try {
      let modId = modules[0]?.id;
      if (!modId) {
        const createdMod = await academyService.createModule({
          course_id: selectedCourseId,
          title: "7-Day Soap Making Program",
          description: "Sequential daily video curriculum.",
          sort_order: 1,
          is_published: true,
        });
        modId = createdMod.id;
      }
      for (const item of SEVEN_DAY_VIDEO_CURRICULUM) {
        const exists = lessons.some((l) => l.day_number === item.day);
        if (!exists) {
          await academyService.createLesson({
            course_id: selectedCourseId,
            module_id: modId,
            title: item.title,
            description: `Upload the real Day ${item.day} video and update duration & notes.`,
            lesson_type: "video",
            day_number: item.day,
            min_watch_percentage: 80,
            require_sequential: true,
            is_preview: false,
            is_published: true,
            sort_order: item.day,
          });
        }
      }
      await refetchContent();
      setFeedback({ type: "ok", msg: "7-Day curriculum records created (upload actual video files to activate playback)." });
    } catch (err: any) {
      setFeedback({ type: "err", msg: err?.message || "Failed to seed 7-day lessons." });
    } finally {
      setSeedingSevenDays(false);
    }
  };

  const handleUploadLessonMedia = async (lesson: CourseLesson, file: File | undefined) => {
    if (!file || !selectedCourseId) return;
    setUploadingMedia(true);
    setFeedback(null);
    try {
      const storagePath = await academyService.uploadPrivateCourseMedia(selectedCourseId, file);
      await academyService.updateLesson(lesson.id, { storage_path: storagePath });
      await refetchContent();
      setFeedback({ type: "ok", msg: `Uploaded private media for "${lesson.title}".` });
    } catch (err: any) {
      setFeedback({ type: "err", msg: err?.message || "Media upload failed." });
    } finally {
      setUploadingMedia(false);
    }
  };

  const handlePreviewMedia = async (storagePath: string | null | undefined) => {
    if (!storagePath) return;
    try {
      const url = await academyService.getSignedCourseMediaUrl(storagePath);
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (err: any) {
      setFeedback({ type: "err", msg: err?.message || "Could not open signed preview." });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Link
            to="/admin/academy"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-500 hover:text-neutral-900 dark:hover:text-white mb-2"
          >
            <ArrowLeft size={14} /> Back to Enrollments
          </Link>
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-neutral-900 dark:text-white">
            Course Content CMS
          </h1>
          <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-1">
            Upload real videos/PDFs into private storage and organize course modules and lessons.
          </p>
        </div>
      </div>

      {overviewError && (
        <div className="rounded-2xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/30 p-4 text-sm text-red-700 dark:text-red-300 flex items-start gap-2.5">
          <AlertCircle size={18} className="shrink-0 mt-0.5" />
          <div>
            Please apply <code className="font-mono">supabase/migrations/20261226030000_soap_academy_lms.sql</code>{" "}
            before managing live course content.
          </div>
        </div>
      )}

      {feedback && (
        <div
          className={`rounded-xl p-3.5 text-sm flex items-center gap-2 border ${
            feedback.type === "ok"
              ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-700 dark:text-emerald-300"
              : "bg-red-500/10 border-red-500/20 text-red-700 dark:text-red-300"
          }`}
        >
          {feedback.type === "ok" ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
          <span>{feedback.msg}</span>
        </div>
      )}

      {/* Course Selector Tabs */}
      <div className="flex flex-wrap gap-2">
        {courses.map((c) => {
          const active = c.id === selectedCourseId;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => setSelectedCourseId(c.id)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium border transition-colors ${
                active
                  ? "bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 border-transparent"
                  : "bg-white dark:bg-neutral-900 border-neutral-200 dark:border-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-800"
              }`}
            >
              {c.course_type === "video" ? <PlayCircle size={16} /> : <FileText size={16} />}
              {c.title}
            </button>
          );
        })}
      </div>

      {selectedCourse && (
        <div className="grid xl:grid-cols-12 gap-6 items-start">
          {/* Course Metadata Form */}
          <form
            onSubmit={handleSaveCourse}
            className="xl:col-span-5 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-6 space-y-4"
          >
            <h2 className="font-serif text-xl font-semibold">Course Settings</h2>

            <div>
              <label className="block text-xs font-medium text-neutral-500 mb-1">Course Title</label>
              <input
                type="text"
                required
                value={courseDraft.title || ""}
                onChange={(e) => setCourseDraft((d) => ({ ...d, title: e.target.value }))}
                className="w-full rounded-xl border border-neutral-200 dark:border-neutral-700 bg-transparent px-3.5 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-500 mb-1">Subtitle</label>
              <input
                type="text"
                value={courseDraft.subtitle || ""}
                onChange={(e) => setCourseDraft((d) => ({ ...d, subtitle: e.target.value }))}
                className="w-full rounded-xl border border-neutral-200 dark:border-neutral-700 bg-transparent px-3.5 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-500 mb-1">Description</label>
              <textarea
                rows={4}
                required
                value={courseDraft.description || ""}
                onChange={(e) => setCourseDraft((d) => ({ ...d, description: e.target.value }))}
                className="w-full rounded-xl border border-neutral-200 dark:border-neutral-700 bg-transparent px-3.5 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-neutral-500 mb-1">Price (₹)</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={courseDraft.price ?? 0}
                  onChange={(e) => setCourseDraft((d) => ({ ...d, price: Number(e.target.value) }))}
                  className="w-full rounded-xl border border-neutral-200 dark:border-neutral-700 bg-transparent px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-500 mb-1">
                  Actual Duration Label
                </label>
                <input
                  type="text"
                  placeholder="Optional (leave blank)"
                  value={courseDraft.duration_label || ""}
                  onChange={(e) => setCourseDraft((d) => ({ ...d, duration_label: e.target.value }))}
                  className="w-full rounded-xl border border-neutral-200 dark:border-neutral-700 bg-transparent px-3.5 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-500 mb-1">
                Cover Image URL (optional)
              </label>
              <input
                type="text"
                value={courseDraft.cover_image || ""}
                onChange={(e) => setCourseDraft((d) => ({ ...d, cover_image: e.target.value }))}
                className="w-full rounded-xl border border-neutral-200 dark:border-neutral-700 bg-transparent px-3.5 py-2 text-sm"
              />
            </div>

            {selectedCourse.course_type === "pdf" && (
              <div className="rounded-xl border border-dashed border-neutral-300 dark:border-neutral-700 p-4 space-y-2.5">
                <div className="text-xs font-semibold">Primary Course PDF (Private Bucket)</div>
                {courseDraft.pdf_storage_path ? (
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono truncate">{courseDraft.pdf_storage_path}</span>
                    <button
                      type="button"
                      onClick={() => handlePreviewMedia(courseDraft.pdf_storage_path)}
                      className="inline-flex items-center gap-1 text-amber-600 hover:underline shrink-0"
                    >
                      <Eye size={13} /> Preview
                    </button>
                  </div>
                ) : (
                  <p className="text-xs text-neutral-500">No PDF uploaded yet.</p>
                )}
                <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-medium cursor-pointer hover:bg-neutral-50 dark:hover:bg-neutral-800">
                  <UploadCloud size={14} />
                  {uploadingMedia ? "Uploading..." : "Upload Course PDF"}
                  <input
                    type="file"
                    accept="application/pdf"
                    className="hidden"
                    disabled={uploadingMedia}
                    onChange={(e) => handleUploadCoursePdf(e.target.files?.[0])}
                  />
                </label>
              </div>
            )}

            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={Boolean(courseDraft.is_published)}
                onChange={(e) => setCourseDraft((d) => ({ ...d, is_published: e.target.checked }))}
              />
              Published in Soap Academy catalog
            </label>

            <button
              type="submit"
              disabled={savingCourse}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 text-sm font-medium hover:opacity-90"
            >
              <Save size={15} /> {savingCourse ? "Saving..." : "Save Course Settings"}
            </button>
          </form>

          {/* Modules & Lessons Manager */}
          <div className="xl:col-span-7 space-y-6">
            {/* Add Module */}
            <form
              onSubmit={handleCreateModule}
              className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-6 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-serif text-xl font-semibold">Add Module</h2>
                {selectedCourse.course_type === "video" && (
                  <button
                    type="button"
                    disabled={seedingSevenDays}
                    onClick={handleSeedSevenDayProgram}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300 text-xs font-semibold hover:bg-amber-500/25 disabled:opacity-50"
                  >
                    {seedingSevenDays ? "Creating..." : "Seed 7-Day Video Curriculum"}
                  </button>
                )}
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={newModTitle}
                  onChange={(e) => setNewModTitle(e.target.value)}
                  placeholder="Module title"
                  className="rounded-xl border border-neutral-200 dark:border-neutral-700 bg-transparent px-3.5 py-2 text-sm"
                />
                <input
                  type="text"
                  value={newModDesc}
                  onChange={(e) => setNewModDesc(e.target.value)}
                  placeholder="Short description (optional)"
                  className="rounded-xl border border-neutral-200 dark:border-neutral-700 bg-transparent px-3.5 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 text-xs font-semibold hover:bg-neutral-50 dark:hover:bg-neutral-800"
              >
                <Plus size={14} /> Create Module
              </button>
            </form>

            {/* Add Lesson */}
            {modules.length > 0 && (
              <form
                onSubmit={handleCreateLesson}
                className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-6 space-y-3"
              >
                <h2 className="font-serif text-xl font-semibold">Add Lesson</h2>
                <div className="grid sm:grid-cols-2 gap-3">
                  <select
                    value={newLesModuleId}
                    onChange={(e) => setNewLesModuleId(e.target.value)}
                    className="rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3.5 py-2 text-sm"
                  >
                    {modules.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.title}
                      </option>
                    ))}
                  </select>
                  <select
                    value={newLesType}
                    onChange={(e) => setNewLesType(e.target.value as any)}
                    className="rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3.5 py-2 text-sm"
                  >
                    <option value="video">Video</option>
                    <option value="pdf">PDF</option>
                    <option value="resource">Resource</option>
                  </select>
                </div>
                <input
                  type="text"
                  required
                  value={newLesTitle}
                  onChange={(e) => setNewLesTitle(e.target.value)}
                  placeholder="Lesson title"
                  className="w-full rounded-xl border border-neutral-200 dark:border-neutral-700 bg-transparent px-3.5 py-2 text-sm"
                />
                <textarea
                  rows={2}
                  value={newLesDesc}
                  onChange={(e) => setNewLesDesc(e.target.value)}
                  placeholder="Lesson description (optional)"
                  className="w-full rounded-xl border border-neutral-200 dark:border-neutral-700 bg-transparent px-3.5 py-2 text-sm"
                />
                <div className="grid sm:grid-cols-3 gap-3">
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={newLesDayNumber}
                    onChange={(e) => setNewLesDayNumber(e.target.value)}
                    placeholder="Day # (1–7)"
                    className="rounded-xl border border-neutral-200 dark:border-neutral-700 bg-transparent px-3.5 py-2 text-sm"
                  />
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={newLesMinWatch}
                    onChange={(e) => setNewLesMinWatch(e.target.value)}
                    placeholder="Min Watch % (80)"
                    className="rounded-xl border border-neutral-200 dark:border-neutral-700 bg-transparent px-3.5 py-2 text-sm"
                  />
                  <input
                    type="number"
                    min={1}
                    value={newLesDuration}
                    onChange={(e) => setNewLesDuration(e.target.value)}
                    placeholder="Duration (sec, optional)"
                    className="rounded-xl border border-neutral-200 dark:border-neutral-700 bg-transparent px-3.5 py-2 text-sm"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-5 text-xs">
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={newLesSequential}
                      onChange={(e) => setNewLesSequential(e.target.checked)}
                    />
                    Require previous day completed
                  </label>
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={newLesPreview}
                      onChange={(e) => setNewLesPreview(e.target.checked)}
                    />
                    Public preview metadata
                  </label>
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={newLesPublished}
                      onChange={(e) => setNewLesPublished(e.target.checked)}
                    />
                    Publish immediately
                  </label>
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 text-xs font-semibold hover:opacity-90"
                >
                  <Plus size={14} /> Create Lesson
                </button>
              </form>
            )}

            {/* Existing Modules & Lessons List */}
            <div className="space-y-4">
              {modules.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-neutral-300 dark:border-neutral-700 p-8 text-center text-xs text-neutral-500">
                  No modules created yet for this course.
                </div>
              ) : (
                modules.map((mod, mIdx) => {
                  const modLessons = lessons.filter((l) => l.module_id === mod.id);
                  return (
                    <div
                      key={mod.id}
                      className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 overflow-hidden"
                    >
                      <div className="px-5 py-3.5 bg-neutral-50 dark:bg-neutral-800/60 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-3">
                        <div>
                          <div className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                            Module {mIdx + 1}
                          </div>
                          <div className="font-semibold text-sm">{mod.title}</div>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            await academyService.deleteModule(mod.id);
                            await refetchContent();
                          }}
                          className="p-1.5 rounded-lg text-neutral-400 hover:text-red-500 hover:bg-red-500/10"
                          title="Delete module"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                      <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
                        {modLessons.length === 0 ? (
                          <div className="p-4 text-xs text-neutral-500">No lessons yet.</div>
                        ) : (
                          modLessons.map((lesson) => (
                            <div
                              key={lesson.id}
                              className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                            >
                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-2 text-sm font-medium">
                                  {lesson.lesson_type === "video" ? (
                                    <PlayCircle size={15} className="text-amber-500" />
                                  ) : (
                                    <FileText size={15} className="text-amber-500" />
                                  )}
                                  <span>{lesson.title}</span>
                                  <span
                                    className={`text-[10px] px-2 py-0.5 rounded-full font-semibold uppercase ${
                                      lesson.is_published
                                        ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                        : "bg-neutral-200 dark:bg-neutral-700 text-neutral-600 dark:text-neutral-300"
                                    }`}
                                  >
                                    {lesson.is_published ? "Published" : "Draft"}
                                  </span>
                                </div>
                                <div className="text-[11px] font-mono text-neutral-500 truncate">
                                  {lesson.storage_path || "No media uploaded yet"}
                                </div>
                              </div>
                              <div className="flex flex-wrap items-center gap-2 shrink-0">
                                <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 text-[11px] font-medium cursor-pointer hover:bg-neutral-50 dark:hover:bg-neutral-800">
                                  <UploadCloud size={13} /> Upload
                                  <input
                                    type="file"
                                    accept={lesson.lesson_type === "video" ? "video/*" : "application/pdf"}
                                    className="hidden"
                                    disabled={uploadingMedia}
                                    onChange={(e) => handleUploadLessonMedia(lesson, e.target.files?.[0])}
                                  />
                                </label>
                                {lesson.storage_path && (
                                  <button
                                    type="button"
                                    onClick={() => handlePreviewMedia(lesson.storage_path)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 text-[11px] font-medium hover:bg-neutral-50 dark:hover:bg-neutral-800"
                                  >
                                    <Eye size={13} /> Preview
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await academyService.updateLesson(lesson.id, {
                                      is_published: !lesson.is_published,
                                    });
                                    await refetchContent();
                                  }}
                                  className="px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 text-[11px] font-medium hover:bg-neutral-50 dark:hover:bg-neutral-800"
                                >
                                  {lesson.is_published ? "Unpublish" : "Publish"}
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await academyService.deleteLesson(lesson.id);
                                    await refetchContent();
                                  }}
                                  className="p-1.5 rounded-lg text-neutral-400 hover:text-red-500 hover:bg-red-500/10"
                                  title="Delete lesson"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
