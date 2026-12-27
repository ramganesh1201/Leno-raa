import { supabase } from "@/lib/supabase";
import {
  INITIAL_ACADEMY_COURSES,
  validatePaymentScreenshotFile,
  validateUtrReference,
  type AdminAuditLog,
  type AdminNotification,
  type Course,
  type CourseCertificate,
  type CourseEntitlement,
  type CourseLesson,
  type CourseModule,
  type CourseOrder,
  type CoursePayment,
  type InventoryMovement,
  type LessonProgress,
  type PublicCertificateVerification,
} from "@/lib/academy";

const sb = supabase as any;

export const PAYMENT_PROOFS_BUCKET = "course-payment-proofs";
export const PRIVATE_MEDIA_BUCKET = "course-media-private";
const SIGNED_URL_TTL_SECONDS = 600; // 10-minute short-lived URLs

export const academyService = {
  // --------------------------------------------------------------------------
  // PUBLIC CATALOG
  // --------------------------------------------------------------------------
  async getPublishedCourses(): Promise<Course[]> {
    try {
      const { data, error } = await sb
        .from("courses")
        .select("*")
        .eq("is_published", true)
        .order("sort_order", { ascending: true });

      if (error || !data || data.length === 0) {
        return INITIAL_ACADEMY_COURSES;
      }
      return data as Course[];
    } catch {
      return INITIAL_ACADEMY_COURSES;
    }
  },

  async getCourseBySlug(slug: string): Promise<{
    course: Course | null;
    modules: CourseModule[];
    previewLessons: CourseLesson[];
  }> {
    try {
      const { data: course, error } = await sb
        .from("courses")
        .select("*")
        .eq("slug", slug)
        .eq("is_published", true)
        .maybeSingle();

      if (error || !course) {
        const fallback = INITIAL_ACADEMY_COURSES.find((c) => c.slug === slug) || null;
        return { course: fallback, modules: [], previewLessons: [] };
      }

      const [{ data: modulesData }, { data: previewData }] = await Promise.all([
        sb
          .from("course_modules")
          .select("*")
          .eq("course_id", course.id)
          .eq("is_published", true)
          .order("sort_order", { ascending: true }),
        sb
          .from("course_lessons")
          .select("*")
          .eq("course_id", course.id)
          .eq("is_published", true)
          .eq("is_preview", true)
          .order("sort_order", { ascending: true }),
      ]);

      return {
        course: course as Course,
        modules: (modulesData || []) as CourseModule[],
        previewLessons: (previewData || []) as CourseLesson[],
      };
    } catch {
      const fallback = INITIAL_ACADEMY_COURSES.find((c) => c.slug === slug) || null;
      return { course: fallback, modules: [], previewLessons: [] };
    }
  },

  // --------------------------------------------------------------------------
  // ENROLLMENT, QR CHECKOUT & PAYMENT SUBMISSION
  // --------------------------------------------------------------------------
  async createCourseOrder(params: {
    courseId: string;
    customerName: string;
    customerEmail: string;
    customerPhone?: string | null;
  }): Promise<CourseOrder> {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error("Please sign in before enrolling in a course.");

    const { data, error } = await sb.rpc("create_course_order", {
      p_course_id: params.courseId,
      p_customer_name: params.customerName,
      p_customer_email: params.customerEmail,
      p_customer_phone: params.customerPhone || null,
    });

    if (error) throw new Error(error.message || "Could not create course enrollment order.");
    return data as CourseOrder;
  },

  async getMyCourseOrderById(orderId: string): Promise<CourseOrder | null> {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return null;

    const { data: order, error } = await sb
      .from("course_orders")
      .select("*, course:courses(*), payments:course_payments(*)")
      .eq("id", orderId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (error) throw error;
    return order as CourseOrder | null;
  },

  async submitCoursePayment(params: {
    orderId: string;
    utrReference: string;
    screenshotFile: File;
  }): Promise<CoursePayment> {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error("Please sign in to submit payment verification.");

    const fileError = validatePaymentScreenshotFile(params.screenshotFile);
    if (fileError) throw new Error(fileError);

    const utrError = validateUtrReference(params.utrReference);
    if (utrError) throw new Error(utrError);

    const ext = (params.screenshotFile.name.split(".").pop() || "png")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");
    const safeExt = ["jpg", "jpeg", "png", "webp"].includes(ext) ? ext : "png";
    const storagePath = `${user.id}/${params.orderId}-${Date.now()}.${safeExt}`;

    const { error: uploadError } = await supabase.storage
      .from(PAYMENT_PROOFS_BUCKET)
      .upload(storagePath, params.screenshotFile, {
        contentType: params.screenshotFile.type,
        upsert: false,
      });

    if (uploadError) {
      throw new Error(
        uploadError.message || "Failed to upload payment screenshot to private storage.",
      );
    }

    const { data, error } = await sb.rpc("submit_course_payment", {
      p_order_id: params.orderId,
      p_utr_reference: params.utrReference.trim(),
      p_screenshot_path: storagePath,
    });

    if (error) {
      throw new Error(error.message || "Could not submit payment proof.");
    }

    return data as CoursePayment;
  },

  // --------------------------------------------------------------------------
  // CUSTOMER MY LEARNING & LMS PLAYER
  // --------------------------------------------------------------------------
  async getMyLearningDashboard(): Promise<{
    orders: CourseOrder[];
    entitlements: CourseEntitlement[];
    progress: LessonProgress[];
    lessonCounts: Record<string, number>;
  }> {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return { orders: [], entitlements: [], progress: [], lessonCounts: {} };
    }

    const [ordersRes, entRes, progRes] = await Promise.all([
      sb
        .from("course_orders")
        .select("*, course:courses(*), payments:course_payments(*)")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false }),
      sb
        .from("course_entitlements")
        .select("*, course:courses(*)")
        .eq("user_id", user.id)
        .order("granted_at", { ascending: false }),
      sb
        .from("lesson_progress")
        .select("*")
        .eq("user_id", user.id)
        .order("last_accessed_at", { ascending: false }),
    ]);

    const entitlements = (entRes.data || []) as CourseEntitlement[];
    const activeCourseIds = entitlements
      .filter((e) => e.status === "active")
      .map((e) => e.course_id);

    const lessonCounts: Record<string, number> = {};
    if (activeCourseIds.length > 0) {
      const { data: lessons } = await sb
        .from("course_lessons")
        .select("id, course_id")
        .in("course_id", activeCourseIds)
        .eq("is_published", true);

      (lessons || []).forEach((l: any) => {
        lessonCounts[l.course_id] = (lessonCounts[l.course_id] || 0) + 1;
      });
    }

    return {
      orders: (ordersRes.data || []) as CourseOrder[],
      entitlements,
      progress: (progRes.data || []) as LessonProgress[],
      lessonCounts,
    };
  },

  async getCourseLearningPayload(courseId: string): Promise<{
    hasAccess: boolean;
    course: Course | null;
    entitlement: CourseEntitlement | null;
    order: CourseOrder | null;
    modules: CourseModule[];
    lessons: CourseLesson[];
    progress: LessonProgress[];
    certificate: CourseCertificate | null;
  }> {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return {
        hasAccess: false,
        course: null,
        entitlement: null,
        order: null,
        modules: [],
        lessons: [],
        progress: [],
        certificate: null,
      };
    }

    // Resolve by UUID or slug cleanly
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(courseId);
    const { data: course } = await sb
      .from("courses")
      .select("*")
      .eq(isUuid ? "id" : "slug", courseId)
      .maybeSingle();

    if (!course) {
      return {
        hasAccess: false,
        course: null,
        entitlement: null,
        order: null,
        modules: [],
        lessons: [],
        progress: [],
        certificate: null,
      };
    }

    // Preferred: server-side manifest RPC enforcing sequential unlocking & masking locked storage paths
    const { data: manifest, error: manifestErr } = await sb.rpc("get_course_learning_manifest", {
      p_course_id: course.id,
    });

    if (!manifestErr && manifest) {
      const [{ data: ent }, { data: ord }] = await Promise.all([
        sb
          .from("course_entitlements")
          .select("*")
          .eq("user_id", user.id)
          .eq("course_id", course.id)
          .maybeSingle(),
        sb
          .from("course_orders")
          .select("*")
          .eq("user_id", user.id)
          .eq("course_id", course.id)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);

      return {
        hasAccess: Boolean(manifest.has_access),
        course: (manifest.course as Course) || (course as Course),
        entitlement: (ent as CourseEntitlement) || null,
        order: (ord as CourseOrder) || null,
        modules: (manifest.modules || []) as CourseModule[],
        lessons: (manifest.lessons || []) as CourseLesson[],
        progress: (manifest.progress || []) as LessonProgress[],
        certificate: (manifest.certificate as CourseCertificate) || null,
      };
    }

    // Safe fallback if migration 20261227000000 has not been applied yet
    const [{ data: ent }, { data: ord }] = await Promise.all([
      sb
        .from("course_entitlements")
        .select("*")
        .eq("user_id", user.id)
        .eq("course_id", course.id)
        .maybeSingle(),
      sb
        .from("course_orders")
        .select("*")
        .eq("user_id", user.id)
        .eq("course_id", course.id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    const hasAccess = Boolean(ent && ent.status === "active");
    if (!hasAccess) {
      return {
        hasAccess: false,
        course: course as Course,
        entitlement: (ent as CourseEntitlement) || null,
        order: (ord as CourseOrder) || null,
        modules: [],
        lessons: [],
        progress: [],
        certificate: null,
      };
    }

    const [modRes, lesRes, progRes] = await Promise.all([
      sb
        .from("course_modules")
        .select("*")
        .eq("course_id", course.id)
        .eq("is_published", true)
        .order("sort_order", { ascending: true }),
      sb
        .from("course_lessons")
        .select("*")
        .eq("course_id", course.id)
        .eq("is_published", true)
        .order("sort_order", { ascending: true }),
      sb
        .from("lesson_progress")
        .select("*")
        .eq("user_id", user.id)
        .eq("course_id", course.id),
    ]);

    const progress = (progRes.data || []) as LessonProgress[];
    const completedSet = new Set(progress.filter((p) => p.completed).map((p) => p.lesson_id));
    const rawLessons = (lesRes.data || []) as CourseLesson[];
    const lessons = rawLessons.map((l, idx) => {
      const priorComplete =
        !l.require_sequential ||
        idx === 0 ||
        rawLessons.slice(0, idx).every((prev) => completedSet.has(prev.id));
      return { ...l, is_unlocked: priorComplete, storage_path: priorComplete ? l.storage_path : null };
    });

    return {
      hasAccess: true,
      course: course as Course,
      entitlement: ent as CourseEntitlement,
      order: (ord as CourseOrder) || null,
      modules: (modRes.data || []) as CourseModule[],
      lessons,
      progress,
      certificate: null,
    };
  },

  async getSignedCourseMediaUrl(storagePath: string, download?: string): Promise<string> {
    if (!storagePath) throw new Error("No media file is attached to this lesson yet.");
    const { data, error } = await supabase.storage
      .from(PRIVATE_MEDIA_BUCKET)
      .createSignedUrl(storagePath, SIGNED_URL_TTL_SECONDS, download ? { download } : undefined);

    if (error || !data?.signedUrl) {
      throw new Error(error?.message || "Unable to authorize media playback. Check course access.");
    }
    return data.signedUrl;
  },

  async getSignedPaymentProofUrl(storagePath: string): Promise<string> {
    if (!storagePath) throw new Error("No screenshot path found.");
    const { data, error } = await supabase.storage
      .from(PAYMENT_PROOFS_BUCKET)
      .createSignedUrl(storagePath, SIGNED_URL_TTL_SECONDS);

    if (error || !data?.signedUrl) {
      throw new Error(error?.message || "Could not load payment screenshot.");
    }
    return data.signedUrl;
  },

  async recordLessonPlayback(params: {
    lessonId: string;
    positionSeconds: number;
    deltaWatchedSeconds: number;
  }): Promise<LessonProgress> {
    const { data, error } = await sb.rpc("record_lesson_playback", {
      p_lesson_id: params.lessonId,
      p_position_seconds: Math.max(0, Math.floor(params.positionSeconds || 0)),
      p_delta_watched_seconds: Math.max(0, Math.floor(params.deltaWatchedSeconds || 0)),
    });
    if (error) throw new Error(error.message || "Could not record playback progress.");
    return data as LessonProgress;
  },

  async completeLesson(lessonId: string): Promise<{
    completed: boolean;
    already_completed?: boolean;
    course_completed?: boolean;
  }> {
    const { data, error } = await sb.rpc("complete_lesson", {
      p_lesson_id: lessonId,
    });
    if (error) throw new Error(error.message || "Lesson completion requirement not yet met.");
    return data;
  },

  async issueMyCertificate(courseId: string): Promise<CourseCertificate> {
    const { data, error } = await sb.rpc("issue_my_course_certificate", {
      p_course_id: courseId,
    });
    if (error) throw new Error(error.message || "Could not issue certificate.");
    return data as CourseCertificate;
  },

  async verifyCertificatePublic(certificateCode: string): Promise<PublicCertificateVerification> {
    const { data, error } = await sb.rpc("verify_course_certificate", {
      p_certificate_code: certificateCode.trim(),
    });
    if (error) throw new Error(error.message || "Unable to verify certificate.");
    return data as PublicCertificateVerification;
  },

  async getAdminCertificates(): Promise<CourseCertificate[]> {
    const { data, error } = await sb
      .from("course_certificates")
      .select("*")
      .order("issued_at", { ascending: false });
    if (error) throw error;
    return (data || []) as CourseCertificate[];
  },

  async revokeCertificate(certificateId: string, reason: string): Promise<CourseCertificate> {
    const { data, error } = await sb.rpc("admin_revoke_certificate", {
      p_certificate_id: certificateId,
      p_reason: reason,
    });
    if (error) throw new Error(error.message || "Could not revoke certificate.");
    return data as CourseCertificate;
  },

  async reissueCertificate(
    certificateId: string,
    studentName?: string,
    reason?: string,
  ): Promise<CourseCertificate> {
    const { data, error } = await sb.rpc("admin_reissue_certificate", {
      p_certificate_id: certificateId,
      p_student_name: studentName || null,
      p_reason: reason || null,
    });
    if (error) throw new Error(error.message || "Could not reissue certificate.");
    return data as CourseCertificate;
  },

  async getAdminAuditLogs(): Promise<AdminAuditLog[]> {
    const { data, error } = await sb
      .from("admin_audit_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw error;
    return (data || []) as AdminAuditLog[];
  },

  async getInventoryMovements(productId?: string): Promise<InventoryMovement[]> {
    let query = sb
      .from("inventory_movements")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100);
    if (productId) query = query.eq("product_id", productId);
    const { data, error } = await query;
    if (error) throw error;
    return (data || []) as InventoryMovement[];
  },

  async adjustProductStock(params: {
    productId: string;
    newStock: number;
    movementType: "restock" | "adjustment" | "sale" | "return" | "archive";
    reason: string;
  }) {
    const { data, error } = await sb.rpc("admin_adjust_product_stock", {
      p_product_id: params.productId,
      p_new_stock: params.newStock,
      p_movement_type: params.movementType,
      p_reason: params.reason,
    });
    if (error) throw new Error(error.message || "Failed to update inventory.");
    return data;
  },

  async saveLessonProgress(params: {
    courseId: string;
    moduleId: string;
    lessonId: string;
    lastPositionSeconds: number;
    completed?: boolean;
  }): Promise<LessonProgress> {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error("Authentication required.");

    const now = new Date().toISOString();
    const payload: Record<string, any> = {
      user_id: user.id,
      course_id: params.courseId,
      module_id: params.moduleId,
      lesson_id: params.lessonId,
      last_position_seconds: Math.max(0, Math.floor(params.lastPositionSeconds || 0)),
      last_accessed_at: now,
    };
    if (params.completed !== undefined) {
      payload.completed = params.completed;
      payload.completed_at = params.completed ? now : null;
    }

    const { data, error } = await sb
      .from("lesson_progress")
      .upsert(payload, { onConflict: "user_id,lesson_id" })
      .select()
      .single();

    if (error) throw error;
    return data as LessonProgress;
  },

  // --------------------------------------------------------------------------
  // ADMIN ACADEMY MANAGEMENT & CONTENT CMS
  // --------------------------------------------------------------------------
  async getAdminAcademyOverview(): Promise<{
    orders: CourseOrder[];
    entitlements: CourseEntitlement[];
    courses: Course[];
    stats: {
      totalEnrollments: number;
      pendingSubmissions: number;
      approvedPayments: number;
      rejectedPayments: number;
      activeStudents: number;
      videoCourseSales: number;
      pdfCourseSales: number;
      totalVerifiedRevenue: number;
    };
  }> {
    const [ordersRes, entRes, coursesRes] = await Promise.all([
      sb
        .from("course_orders")
        .select("*, course:courses(*), payments:course_payments(*)")
        .order("created_at", { ascending: false }),
      sb.from("course_entitlements").select("*, course:courses(*)").order("granted_at", { ascending: false }),
      sb.from("courses").select("*").order("sort_order", { ascending: true }),
    ]);

    if (ordersRes.error) throw ordersRes.error;

    const orders = (ordersRes.data || []) as CourseOrder[];
    const entitlements = (entRes.data || []) as CourseEntitlement[];
    const courses = (coursesRes.data || []) as Course[];

    const entByOrder = new Map<string, CourseEntitlement>();
    entitlements.forEach((e) => {
      if (e.order_id) entByOrder.set(e.order_id, e);
    });
    const enrichedOrders = orders.map((o) => ({
      ...o,
      entitlement: entByOrder.get(o.id) || null,
    }));

    const approvedOrders = orders.filter((o) => o.payment_status === "approved");
    const activeStudents = new Set(
      entitlements.filter((e) => e.status === "active").map((e) => e.user_id),
    ).size;

    return {
      orders: enrichedOrders,
      entitlements,
      courses,
      stats: {
        totalEnrollments: orders.length,
        pendingSubmissions: orders.filter((o) => o.payment_status === "submitted").length,
        approvedPayments: approvedOrders.length,
        rejectedPayments: orders.filter((o) => o.payment_status === "rejected").length,
        activeStudents,
        videoCourseSales: approvedOrders.filter((o) => o.course?.course_type === "video").length,
        pdfCourseSales: approvedOrders.filter((o) => o.course?.course_type === "pdf").length,
        totalVerifiedRevenue: approvedOrders.reduce((s, o) => s + Number(o.amount || 0), 0),
      },
    };
  },

  async reviewCoursePayment(params: {
    orderId: string;
    paymentId: string;
    decision: "approved" | "rejected";
    rejectionReason?: string;
  }) {
    const { data, error } = await sb.rpc("admin_review_course_payment", {
      p_order_id: params.orderId,
      p_payment_id: params.paymentId,
      p_decision: params.decision,
      p_rejection_reason: params.rejectionReason || null,
    });
    if (error) throw new Error(error.message || "Failed to review payment.");
    return data;
  },

  async setEntitlementStatus(entitlementId: string, status: "active" | "suspended" | "revoked") {
    const { data, error } = await sb.rpc("admin_set_entitlement_status", {
      p_entitlement_id: entitlementId,
      p_status: status,
    });
    if (error) throw new Error(error.message || "Failed to update entitlement.");
    return data;
  },

  async getAdminNotifications(): Promise<AdminNotification[]> {
    const { data, error } = await sb
      .from("admin_notifications")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(50);

    if (error) throw error;
    return (data || []) as AdminNotification[];
  },

  async markAdminNotificationRead(notificationId?: string) {
    let query = sb
      .from("admin_notifications")
      .update({ is_read: true, read_at: new Date().toISOString() });
    if (notificationId) {
      query = query.eq("id", notificationId);
    } else {
      query = query.eq("is_read", false);
    }
    const { error } = await query;
    if (error) throw error;
  },

  // Course Content Admin CRUD
  async getAdminCourseContent(courseId: string): Promise<{
    modules: CourseModule[];
    lessons: CourseLesson[];
  }> {
    const [modRes, lesRes] = await Promise.all([
      sb.from("course_modules").select("*").eq("course_id", courseId).order("sort_order", { ascending: true }),
      sb.from("course_lessons").select("*").eq("course_id", courseId).order("sort_order", { ascending: true }),
    ]);
    if (modRes.error) throw modRes.error;
    if (lesRes.error) throw lesRes.error;
    return {
      modules: (modRes.data || []) as CourseModule[],
      lessons: (lesRes.data || []) as CourseLesson[],
    };
  },

  async updateCourse(courseId: string, updates: Partial<Course>) {
    const { data, error } = await sb
      .from("courses")
      .update({ ...updates, updated_at: new Date().toISOString() })
      .eq("id", courseId)
      .select()
      .single();
    if (error) throw error;
    return data as Course;
  },

  async createModule(payload: {
    course_id: string;
    title: string;
    description?: string;
    sort_order: number;
    is_published: boolean;
  }) {
    const { data, error } = await sb.from("course_modules").insert(payload).select().single();
    if (error) throw error;
    return data as CourseModule;
  },

  async updateModule(moduleId: string, updates: Partial<CourseModule>) {
    const { data, error } = await sb
      .from("course_modules")
      .update({ ...updates, updated_at: new Date().toISOString() })
      .eq("id", moduleId)
      .select()
      .single();
    if (error) throw error;
    return data as CourseModule;
  },

  async deleteModule(moduleId: string) {
    const { error } = await sb.from("course_modules").delete().eq("id", moduleId);
    if (error) throw error;
  },

  async createLesson(payload: {
    course_id: string;
    module_id: string;
    title: string;
    description?: string;
    lesson_type: "video" | "pdf" | "resource";
    storage_path?: string | null;
    duration_seconds?: number | null;
    day_number?: number | null;
    min_watch_percentage?: number;
    require_sequential?: boolean;
    is_preview: boolean;
    is_published: boolean;
    sort_order: number;
  }) {
    const { data, error } = await sb.from("course_lessons").insert(payload).select().single();
    if (error) throw error;
    return data as CourseLesson;
  },

  async updateLesson(lessonId: string, updates: Partial<CourseLesson>) {
    const { data, error } = await sb
      .from("course_lessons")
      .update({ ...updates, updated_at: new Date().toISOString() })
      .eq("id", lessonId)
      .select()
      .single();
    if (error) throw error;
    return data as CourseLesson;
  },

  async deleteLesson(lessonId: string) {
    const { error } = await sb.from("course_lessons").delete().eq("id", lessonId);
    if (error) throw error;
  },

  async uploadPrivateCourseMedia(courseId: string, file: File): Promise<string> {
    const cleanName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const objectPath = `${courseId}/${Date.now()}-${cleanName}`;
    const { error } = await supabase.storage
      .from(PRIVATE_MEDIA_BUCKET)
      .upload(objectPath, file, {
        contentType: file.type || "application/octet-stream",
        upsert: false,
      });
    if (error) throw new Error(error.message || "Private media upload failed.");
    return objectPath;
  },

  async validateLessonVideo(params: {
    provider: "google_drive" | "cloudflare_stream" | "supabase_private";
    input: string;
  }): Promise<{
    valid: boolean;
    verified: boolean;
    status: "valid" | "warning" | "unverified" | "error";
    assetId?: string;
    embedUrl?: string;
    durationSeconds?: number | null;
    apiChecked: boolean;
    message: string;
  }> {
    const { data: sessionRes } = await supabase.auth.getSession();
    const accessToken = sessionRes?.session?.access_token;
    if (!accessToken) {
      throw new Error("Admin session expired. Please sign in again.");
    }

    const res = await fetch("/api/academy/validate-video", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(params),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || `Video validation endpoint returned HTTP ${res.status}.`);
    }
    return data;
  },

  async requestPlaybackToken(params: {
    courseId: string;
    lessonId: string;
  }): Promise<{
    provider: "google_drive" | "cloudflare_stream" | "supabase_private";
    playbackUrl: string;
    expiresAt: string | null;
    downloadPrevention: "signed_token" | "signed_url" | "limited";
    warning?: string;
  }> {
    const { data: sessionRes } = await supabase.auth.getSession();
    const accessToken = sessionRes?.session?.access_token;
    if (!accessToken) {
      throw new Error("Please sign in to watch this lesson.");
    }

    const res = await fetch("/api/academy/playback-token", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(params),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || `Playback authorization failed (HTTP ${res.status}).`);
    }
    return data;
  },

  async updateLessonVideoConfig(
    lessonId: string,
    payload: {
      title?: string;
      description?: string;
      video_provider: "google_drive" | "cloudflare_stream" | "supabase_private";
      provider_asset_id: string | null;
      provider_url: string | null;
      duration_seconds?: number | null;
      video_validation_status: "unconfigured" | "pending" | "unverified" | "valid" | "warning" | "error";
      video_validation_message?: string | null;
      apiChecked?: boolean;
      is_published?: boolean;
    },
  ) {
    // Intentionally does NOT touch lesson_progress so replacing a video preserves student history
    const { apiChecked, ...dbFields } = payload;
    const updateBody: Record<string, any> = {
      ...dbFields,
      updated_at: new Date().toISOString(),
    };
    // Only stamp video_last_validated_at when a live server API check actually ran!
    if (apiChecked) {
      updateBody.video_last_validated_at = new Date().toISOString();
    }

    const { data, error } = await sb
      .from("course_lessons")
      .update(updateBody)
      .eq("id", lessonId)
      .select()
      .single();
    if (error) throw new Error(error.message || "Failed to save lesson video configuration.");
    return data as CourseLesson;
  },

  async logPlaybackDiagnostic(params: {
    courseId: string;
    lessonId: string;
    provider: string;
    errorCode?: string;
    errorMessage: string;
  }) {
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      await sb.from("course_playback_diagnostics").insert({
        user_id: user.id,
        course_id: params.courseId,
        lesson_id: params.lessonId,
        provider: params.provider,
        error_code: params.errorCode || null,
        error_message: params.errorMessage.slice(0, 300),
        user_agent: typeof navigator !== "undefined" ? navigator.userAgent.slice(0, 200) : null,
      });
    } catch {
      // Never block playback if diagnostics table isn't migrated yet
    }
  },
};
