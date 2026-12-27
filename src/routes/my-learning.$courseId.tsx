import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  GraduationCap,
  Lock,
  Menu,
  PlayCircle,
  ShieldCheck,
  X,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { academyKeys, useCourseLearning } from "@/hooks/useAcademy";
import { academyService } from "@/services/academy.service";
import { CertificateCard } from "@/components/academy/CertificateCard";
import {
  formatDurationSeconds,
  PROGRESS_SAVE_THROTTLE_MS,
  type CourseCertificate,
  type CourseLesson,
  type LessonProgress,
} from "@/lib/academy";

export const Route = createFileRoute("/my-learning/$courseId")({
  head: () => ({
    meta: [{ title: "Learning Studio — Leno-Raa Soap Academy" }],
  }),
  component: CourseLearningPlayerPage,
});

function CourseLearningPlayerPage() {
  const { courseId } = Route.useParams();
  const { user, isLoading: isAuthLoading } = useAuth();
  const queryClient = useQueryClient();
  const { data, isLoading, error, refetch } = useCourseLearning(courseId);

  const [activeLessonId, setActiveLessonId] = useState<string | null>(null);
  const [signedMediaUrl, setSignedMediaUrl] = useState<string | null>(null);
  const [mediaLoading, setMediaLoading] = useState(false);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [localProgressMap, setLocalProgressMap] = useState<Record<string, LessonProgress>>({});
  const [savingCompletion, setSavingCompletion] = useState(false);
  const [certificate, setCertificate] = useState<CourseCertificate | null>(null);
  const [issuingCert, setIssuingCert] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const lastSavedAtRef = useRef<number>(0);
  const lastRecordedPosRef = useRef<number>(0);

  const course = data?.course;
  const modules = data?.modules || [];
  const lessons = data?.lessons || [];
  const serverProgress = data?.progress || [];

  useEffect(() => {
    const map: Record<string, LessonProgress> = {};
    serverProgress.forEach((p) => {
      map[p.lesson_id] = p;
    });
    setLocalProgressMap(map);
  }, [serverProgress]);

  useEffect(() => {
    if (data?.certificate) setCertificate(data.certificate);
  }, [data?.certificate]);

  const isLessonUnlocked = useCallback(
    (lesson: CourseLesson) => {
      if (lesson.is_unlocked !== undefined) return lesson.is_unlocked;
      if (!lesson.require_sequential) return true;
      const idx = lessons.findIndex((l) => l.id === lesson.id);
      if (idx <= 0) return true;
      return lessons.slice(0, idx).every((prev) => Boolean(localProgressMap[prev.id]?.completed));
    },
    [lessons, localProgressMap],
  );

  // Select initial unlocked lesson (resume last accessed or first unlocked)
  useEffect(() => {
    if (lessons.length === 0 || activeLessonId) return;
    const sortedProg = [...serverProgress].sort(
      (a, b) => new Date(b.last_accessed_at).getTime() - new Date(a.last_accessed_at).getTime(),
    );
    const resume = sortedProg
      .map((p) => lessons.find((l) => l.id === p.lesson_id))
      .find((l) => l && isLessonUnlocked(l));
    setActiveLessonId(resume?.id || lessons[0].id);
  }, [lessons, serverProgress, activeLessonId, isLessonUnlocked]);

  const activeLesson: CourseLesson | null = useMemo(
    () => lessons.find((l) => l.id === activeLessonId) || null,
    [lessons, activeLessonId],
  );

  const activeUnlocked = activeLesson ? isLessonUnlocked(activeLesson) : false;
  const activeIndex = useMemo(
    () => (activeLesson ? lessons.findIndex((l) => l.id === activeLesson.id) : -1),
    [lessons, activeLesson],
  );
  const prevLesson = activeIndex > 0 ? lessons[activeIndex - 1] : null;
  const nextLesson = activeIndex >= 0 && activeIndex < lessons.length - 1 ? lessons[activeIndex + 1] : null;

  // Never request signed URLs for locked lessons!
  const targetStoragePath = activeUnlocked
    ? activeLesson?.storage_path || (course?.course_type === "pdf" ? course.pdf_storage_path : null)
    : null;

  useEffect(() => {
    let cancelled = false;
    async function loadSignedUrl() {
      if (!data?.hasAccess || !targetStoragePath) {
        setSignedMediaUrl(null);
        setMediaError(null);
        return;
      }
      setMediaLoading(true);
      setMediaError(null);
      try {
        const url = await academyService.getSignedCourseMediaUrl(targetStoragePath);
        if (!cancelled) setSignedMediaUrl(url);
      } catch (err: any) {
        if (!cancelled) {
          setSignedMediaUrl(null);
          setMediaError(err?.message || "Unable to authorize this learning resource.");
        }
      } finally {
        if (!cancelled) setMediaLoading(false);
      }
    }
    loadSignedUrl();
    return () => {
      cancelled = true;
    };
  }, [data?.hasAccess, targetStoragePath]);

  const sendPlaybackHeartbeat = useCallback(
    async (lesson: CourseLesson, currentPos: number, force = false) => {
      if (!course || !user || !isLessonUnlocked(lesson)) return;
      const now = Date.now();
      if (!force && now - lastSavedAtRef.current < PROGRESS_SAVE_THROTTLE_MS) return;
      const delta = Math.max(0, Math.min(35, Math.floor(currentPos - lastRecordedPosRef.current)));
      lastSavedAtRef.current = now;
      lastRecordedPosRef.current = currentPos;

      try {
        const updated = await academyService.recordLessonPlayback({
          lessonId: lesson.id,
          positionSeconds: currentPos,
          deltaWatchedSeconds: delta,
        });
        setLocalProgressMap((prev) => ({ ...prev, [lesson.id]: updated }));
      } catch {
        // Fallback to safe client record only if RPC not yet migrated
      }
    },
    [course, user, isLessonUnlocked],
  );

  const handleVideoLoadedMetadata = () => {
    if (!videoRef.current || !activeLesson) return;
    const saved = localProgressMap[activeLesson.id]?.last_position_seconds || 0;
    lastRecordedPosRef.current = saved;
    if (saved > 2 && saved < (videoRef.current.duration || Infinity) - 2) {
      videoRef.current.currentTime = saved;
    }
  };

  const handleCompleteLesson = async () => {
    if (!activeLesson || !course) return;
    setSavingCompletion(true);
    setActionMsg(null);
    try {
      const res = await academyService.completeLesson(activeLesson.id);
      await refetch();
      queryClient.invalidateQueries({ queryKey: academyKeys.myLearning(user?.id) });
      setActionMsg({
        type: "ok",
        text: res.course_completed
          ? "All lessons verified complete! You can now claim your certificate below."
          : "Lesson marked complete. Next day unlocked!",
      });
    } catch (err: any) {
      setActionMsg({
        type: "err",
        text: err?.message || "Lesson completion requirements are not met yet.",
      });
    } finally {
      setSavingCompletion(false);
    }
  };

  const handleClaimCertificate = async () => {
    if (!course) return;
    setIssuingCert(true);
    setActionMsg(null);
    try {
      const issued = await academyService.issueMyCertificate(course.id);
      setCertificate(issued);
      setActionMsg({ type: "ok", text: "Your verified Leno-Raa certificate is ready!" });
    } catch (err: any) {
      setActionMsg({
        type: "err",
        text: err?.message || "Complete all 7 lessons to claim your certificate.",
      });
    } finally {
      setIssuingCert(false);
    }
  };

  const handleAuthorizedDownload = async (storagePath: string, filename?: string) => {
    try {
      const url = await academyService.getSignedCourseMediaUrl(
        storagePath,
        filename || "lenoraa-course-material.pdf",
      );
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (err: any) {
      setMediaError(err?.message || "Could not generate secure download link.");
    }
  };

  if (isAuthLoading || (user && isLoading)) {
    return (
      <div className="min-h-screen pt-36 pb-24 px-6 flex items-center justify-center text-xs uppercase tracking-[0.18em] text-[color:var(--muted-foreground)]">
        Verifying course entitlement...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-[75vh] pt-36 pb-24 px-6 flex items-center justify-center">
        <div className="max-w-md w-full rounded-3xl border border-[color:var(--border)] bg-[color:var(--background)] p-10 text-center space-y-5 shadow-sm">
          <Lock size={34} className="mx-auto text-[color:var(--gold)]" strokeWidth={1.5} />
          <h1 className="text-display text-3xl">Access Denied</h1>
          <p className="text-sm text-[color:var(--muted-foreground)]">
            Please sign in with the Leno-Raa account that purchased this course.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <Link to="/auth/login" className="btn-lux">
              Sign In
            </Link>
            <Link to="/soap-academy" className="btn-ghost-lux">
              Soap Academy
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (error || !data?.hasAccess || !course) {
    const orderStatus = data?.order?.payment_status;
    return (
      <div className="min-h-[75vh] pt-36 pb-24 px-6 flex items-center justify-center">
        <div className="max-w-lg w-full rounded-3xl border border-[color:var(--border)] bg-[color:var(--background)] p-10 text-center space-y-5 shadow-sm">
          <Lock size={36} className="mx-auto text-[color:var(--gold)]" strokeWidth={1.5} />
          <h1 className="text-display text-3xl">Course Access Restricted</h1>
          <p className="text-sm text-[color:var(--muted-foreground)] leading-relaxed">
            {orderStatus === "submitted"
              ? "Your payment is awaiting verification. Access opens automatically once an administrator approves your payment."
              : orderStatus === "rejected"
                ? "Your previous payment submission could not be verified. Please review the reason in My Learning."
                : "You do not have an active entitlement for this course. Purchasing one course does not unlock the other."}
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link to="/account/my-learning" className="btn-lux">
              Go to My Learning
            </Link>
            <Link to="/soap-academy" className="btn-ghost-lux">
              Explore Courses
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const completedCount = lessons.filter((l) => localProgressMap[l.id]?.completed).length;
  const progressPct = lessons.length > 0 ? Math.round((completedCount / lessons.length) * 100) : 0;
  const isAllComplete = lessons.length > 0 && completedCount === lessons.length;
  const isVideoCourse = course.course_type === "video";
  const currentProg = activeLesson ? localProgressMap[activeLesson.id] : undefined;
  const isCurrentCompleted = Boolean(currentProg?.completed);
  const watchPct = Math.round(Number(currentProg?.verified_watch_percentage || 0));
  const minWatchPct = activeLesson?.min_watch_percentage ?? 80;

  const sidebarContent = (
    <div className="flex flex-col h-full">
      <div className="p-5 border-b border-[color:var(--border)] space-y-3">
        <Link
          to="/account/my-learning"
          className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[color:var(--muted-foreground)] hover:text-[color:var(--gold)] transition-colors"
        >
          <ArrowLeft size={13} /> My Learning
        </Link>
        <h2 className="text-display text-xl leading-snug">{course.title}</h2>
        {lessons.length > 0 && (
          <div className="space-y-1.5">
            <div className="flex justify-between text-[11px] text-[color:var(--muted-foreground)]">
              <span>
                {completedCount} of {lessons.length} completed
              </span>
              <span className="font-semibold text-[color:var(--foreground)]">{progressPct}%</span>
            </div>
            <div className="h-1.5 rounded-full bg-[color:var(--cream)] overflow-hidden">
              <div
                className="h-full bg-[color:var(--forest)] rounded-full transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {modules.length === 0 ? (
          <p className="text-xs text-[color:var(--muted-foreground)] px-2 py-4">
            No modules published yet. Content uploaded in Admin Course CMS will appear here.
          </p>
        ) : (
          modules.map((mod, mIdx) => {
            const modLessons = lessons.filter((l) => l.module_id === mod.id);
            return (
              <div key={mod.id} className="space-y-2">
                <div className="px-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-[color:var(--gold)]">
                  Module {mIdx + 1} · {mod.title}
                </div>
                <ul className="space-y-1.5">
                  {modLessons.map((lesson) => {
                    const isActive = activeLesson?.id === lesson.id;
                    const done = Boolean(localProgressMap[lesson.id]?.completed);
                    const unlocked = isLessonUnlocked(lesson);
                    const dur = formatDurationSeconds(lesson.duration_seconds);
                    return (
                      <li key={lesson.id}>
                        <button
                          type="button"
                          onClick={() => {
                            if (!unlocked) {
                              setActionMsg({
                                type: "err",
                                text: "Complete the previous day first to unlock this lesson.",
                              });
                              return;
                            }
                            setActionMsg(null);
                            setActiveLessonId(lesson.id);
                            setSidebarOpen(false);
                          }}
                          className={`w-full text-left flex items-start gap-2.5 px-3 py-2.5 rounded-xl text-xs transition-colors ${
                            !unlocked
                              ? "opacity-55 cursor-not-allowed bg-[color:var(--cream)]/40 text-[color:var(--muted-foreground)]"
                              : isActive
                                ? "bg-[color:var(--forest)] text-white"
                                : "hover:bg-[color:var(--cream)] text-[color:var(--foreground)]"
                          }`}
                        >
                          {done ? (
                            <CheckCircle2
                              size={15}
                              className={`shrink-0 mt-0.5 ${isActive ? "text-[color:var(--gold)]" : "text-[color:var(--forest)]"}`}
                            />
                          ) : !unlocked ? (
                            <Lock size={14} className="shrink-0 mt-0.5" />
                          ) : lesson.lesson_type === "video" ? (
                            <PlayCircle size={15} className="shrink-0 mt-0.5 opacity-80" />
                          ) : (
                            <FileText size={15} className="shrink-0 mt-0.5 opacity-80" />
                          )}
                          <span className="flex-1 min-w-0">
                            <span className="block font-medium leading-snug">{lesson.title}</span>
                            <span
                              className={`block mt-0.5 text-[10px] ${
                                isActive ? "text-white/75" : "text-[color:var(--muted-foreground)]"
                              }`}
                            >
                              {!unlocked ? "Locked — complete previous day" : done ? "Completed" : dur || "Unlocked"}
                            </span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen pt-28 pb-20 px-4 sm:px-6 lg:px-10 bg-[color:var(--ivory)]">
      <div className="mx-auto max-w-[1440px]">
        {/* Mobile sidebar trigger */}
        <div className="lg:hidden mb-4 flex items-center justify-between gap-3 print:hidden">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="btn-ghost-lux !py-2.5 !px-4"
          >
            <Menu size={16} /> 7-Day Lessons
          </button>
          <span className="text-xs font-semibold text-[color:var(--muted-foreground)] truncate">
            {progressPct}% complete
          </span>
        </div>

        {/* Mobile Drawer */}
        {sidebarOpen && (
          <div className="fixed inset-0 z-[70] lg:hidden print:hidden">
            <div className="absolute inset-0 bg-black/45" onClick={() => setSidebarOpen(false)} />
            <div className="absolute inset-y-0 left-0 w-[85vw] max-w-sm bg-[color:var(--background)] border-r border-[color:var(--border)] shadow-2xl flex flex-col">
              <div className="flex justify-end p-3 border-b border-[color:var(--border)]">
                <button
                  type="button"
                  onClick={() => setSidebarOpen(false)}
                  aria-label="Close lessons drawer"
                  className="p-2 rounded-lg hover:bg-[color:var(--cream)]"
                >
                  <X size={18} />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto">{sidebarContent}</div>
            </div>
          </div>
        )}

        <div className="grid lg:grid-cols-[320px_1fr] gap-6 items-start">
          {/* Desktop Sidebar */}
          <aside className="hidden lg:block sticky top-28 max-h-[calc(100vh-8.5rem)] rounded-3xl border border-[color:var(--border)] bg-[color:var(--background)] overflow-hidden shadow-sm print:hidden">
            {sidebarContent}
          </aside>

          {/* Main Content */}
          <div className="space-y-6 min-w-0">
            {actionMsg && (
              <div
                className={`rounded-2xl px-4 py-3 text-xs font-medium border flex items-center gap-2 print:hidden ${
                  actionMsg.type === "ok"
                    ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-800"
                    : "bg-red-500/10 border-red-500/25 text-red-700"
                }`}
              >
                {actionMsg.type === "ok" ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
                <span>{actionMsg.text}</span>
              </div>
            )}

            <div className="rounded-3xl border border-[color:var(--border)] bg-[color:var(--background)] overflow-hidden shadow-sm print:hidden">
              {activeLesson && !activeUnlocked ? (
                <div className="p-14 text-center space-y-4 bg-[color:var(--cream)]/30">
                  <Lock size={38} className="mx-auto text-[color:var(--gold)]" strokeWidth={1.5} />
                  <h2 className="text-display text-2xl sm:text-3xl">Lesson Locked</h2>
                  <p className="text-sm text-[color:var(--muted-foreground)] max-w-md mx-auto">
                    This lesson unlocks automatically once the previous day is verified complete.
                  </p>
                </div>
              ) : mediaLoading ? (
                <div className="aspect-video flex items-center justify-center bg-[color:var(--cream)]/50 text-xs uppercase tracking-[0.16em] text-[color:var(--muted-foreground)]">
                  Authorizing private media stream...
                </div>
              ) : mediaError ? (
                <div className="p-10 text-center space-y-3 bg-red-500/5">
                  <AlertCircle size={30} className="mx-auto text-red-600" />
                  <h3 className="font-semibold text-sm text-red-700">Playback Error</h3>
                  <p className="text-xs text-red-700/90 max-w-md mx-auto">{mediaError}</p>
                </div>
              ) : isVideoCourse && activeLesson?.lesson_type === "video" && signedMediaUrl ? (
                <div className="bg-black aspect-video">
                  <video
                    ref={videoRef}
                    src={signedMediaUrl}
                    controls
                    controlsList="nodownload"
                    onLoadedMetadata={handleVideoLoadedMetadata}
                    onTimeUpdate={() =>
                      videoRef.current &&
                      activeLesson &&
                      sendPlaybackHeartbeat(activeLesson, videoRef.current.currentTime)
                    }
                    onPause={() =>
                      videoRef.current &&
                      activeLesson &&
                      sendPlaybackHeartbeat(activeLesson, videoRef.current.currentTime, true)
                    }
                    onEnded={() =>
                      videoRef.current &&
                      activeLesson &&
                      sendPlaybackHeartbeat(activeLesson, videoRef.current.currentTime, true)
                    }
                    className="w-full h-full"
                  />
                </div>
              ) : (!isVideoCourse || activeLesson?.lesson_type === "pdf") && signedMediaUrl ? (
                <div>
                  <div className="px-6 py-4 bg-[color:var(--cream)]/50 border-b border-[color:var(--border)] flex flex-wrap items-center justify-between gap-3">
                    <div className="inline-flex items-center gap-2 text-sm font-medium">
                      <FileText size={16} className="text-[color:var(--gold)]" />
                      {activeLesson?.title || course.title}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        handleAuthorizedDownload(targetStoragePath!, `${course.slug}.pdf`)
                      }
                      className="btn-lux !py-2 !px-4"
                    >
                      <Download size={14} /> Download PDF
                    </button>
                  </div>
                  <iframe
                    src={signedMediaUrl}
                    title={activeLesson?.title || course.title}
                    className="w-full h-[65vh] min-h-[480px] border-0 bg-neutral-100"
                  />
                </div>
              ) : (
                <div className="p-12 sm:p-16 text-center space-y-4 bg-[color:var(--cream)]/30">
                  <GraduationCap
                    size={40}
                    className="mx-auto text-[color:var(--gold)]"
                    strokeWidth={1.4}
                  />
                  <h2 className="text-display text-2xl sm:text-3xl">
                    {activeLesson ? activeLesson.title : "Your course access is active"}
                  </h2>
                  <p className="text-sm text-[color:var(--muted-foreground)] max-w-md mx-auto leading-relaxed">
                    {isVideoCourse
                      ? "No real video file has been uploaded for this day yet. Once the Leno-Raa studio uploads the video in Admin Course Content, it will play securely right here."
                      : "No PDF course document has been uploaded yet. Once uploaded in Admin Course Content, your embedded reader and authorized download button will appear here."}
                  </p>
                </div>
              )}

              {/* Lesson Controls Bar */}
              {activeLesson && activeUnlocked && (
                <div className="p-6 sm:p-7 border-t border-[color:var(--border)] space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div className="min-w-0">
                      <h1 className="text-display text-2xl sm:text-3xl leading-snug">
                        {activeLesson.title}
                      </h1>
                      {activeLesson.description && (
                        <p className="mt-2 text-sm leading-relaxed text-[color:var(--muted-foreground)]">
                          {activeLesson.description}
                        </p>
                      )}
                      {isVideoCourse && activeLesson.duration_seconds ? (
                        <p className="mt-2 text-xs text-[color:var(--muted-foreground)]">
                          Verified watch progress:{" "}
                          <strong className="text-[color:var(--foreground)]">{watchPct}%</strong>{" "}
                          (required: {minWatchPct}%)
                        </p>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      onClick={handleCompleteLesson}
                      disabled={savingCompletion || isCurrentCompleted}
                      className={isCurrentCompleted ? "btn-ghost-lux shrink-0" : "btn-lux shrink-0"}
                    >
                      <CheckCircle2 size={15} />
                      {savingCompletion
                        ? "Verifying..."
                        : isCurrentCompleted
                          ? "Completed"
                          : "Mark as Completed"}
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[color:var(--border)]/60">
                    <button
                      type="button"
                      disabled={!prevLesson}
                      onClick={() => prevLesson && setActiveLessonId(prevLesson.id)}
                      className="btn-ghost-lux !py-2.5 !px-4 disabled:opacity-40"
                    >
                      <ChevronLeft size={15} /> Previous Lesson
                    </button>
                    <button
                      type="button"
                      disabled={!nextLesson || !isLessonUnlocked(nextLesson)}
                      onClick={() =>
                        nextLesson && isLessonUnlocked(nextLesson) && setActiveLessonId(nextLesson.id)
                      }
                      className="btn-lux !py-2.5 !px-4 disabled:opacity-40"
                    >
                      {nextLesson && !isLessonUnlocked(nextLesson) ? (
                        <>
                          <Lock size={14} /> Complete Day {activeLesson.day_number || activeIndex + 1} First
                        </>
                      ) : (
                        <>
                          Next Lesson <ChevronRight size={15} />
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Certificate Section */}
            <div className="rounded-3xl border border-[color:var(--border)] bg-[color:var(--background)] p-6 sm:p-8 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[color:var(--forest)]/10 text-[color:var(--forest)] flex items-center justify-center">
                    <Award size={20} />
                  </div>
                  <div>
                    <h2 className="text-display text-2xl">Completion Certificate</h2>
                    <p className="text-xs text-[color:var(--muted-foreground)]">
                      {certificate
                        ? "Issued and publicly verifiable."
                        : isAllComplete
                          ? "All lessons verified complete — claim your PDF certificate."
                          : `Complete all ${lessons.length || 7} lessons in sequence to unlock your certificate (${completedCount}/${lessons.length || 7} done).`}
                    </p>
                  </div>
                </div>
                {!certificate && isAllComplete && (
                  <button
                    type="button"
                    disabled={issuingCert}
                    onClick={handleClaimCertificate}
                    className="btn-lux shrink-0"
                  >
                    <Award size={15} /> {issuingCert ? "Issuing..." : "Claim Certificate"}
                  </button>
                )}
              </div>

              {certificate && <CertificateCard certificate={certificate} />}
            </div>

            {/* Security & Technical Transparency */}
            <div className="grid md:grid-cols-2 gap-6 print:hidden">
              <div className="rounded-3xl border border-[color:var(--border)] bg-[color:var(--background)] p-6 space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <BookOpen size={16} className="text-[color:var(--gold)]" /> Learning Resources
                </div>
                {activeLesson?.attachments && activeLesson.attachments.length > 0 ? (
                  <ul className="space-y-2">
                    {activeLesson.attachments.map((att, idx) => (
                      <li key={idx}>
                        <button
                          type="button"
                          onClick={() => handleAuthorizedDownload(att.storage_path, att.name)}
                          className="w-full flex items-center justify-between gap-2 p-3 rounded-xl border border-[color:var(--border)] hover:border-[color:var(--gold)] text-xs font-medium transition-colors"
                        >
                          <span className="truncate">{att.name}</span>
                          <Download size={14} className="shrink-0 text-[color:var(--gold)]" />
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-[color:var(--muted-foreground)]">
                    No extra attachments uploaded for this lesson.
                  </p>
                )}
              </div>

              <div className="rounded-3xl border border-[color:var(--border)] bg-[color:var(--cream)]/40 p-6 space-y-2.5">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <ShieldCheck size={16} className="text-[color:var(--gold)]" /> Protected Playback Notice
                </div>
                <p className="text-xs leading-relaxed text-[color:var(--muted-foreground)]">
                  Sequential locking, watch-progress verification, and short-lived signed media links
                  are enforced on the server. Note that browser-based playback cannot completely
                  prevent OS-level screen recording.
                </p>
                <Link
                  to="/contact"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[color:var(--forest)] hover:text-[color:var(--gold)] transition-colors"
                >
                  Contact Leno-Raa Support <ArrowRight size={13} />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
