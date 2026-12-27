export type CourseType = "video" | "pdf";
export type CoursePaymentStatus =
  | "awaiting_payment"
  | "submitted"
  | "approved"
  | "rejected"
  | "cancelled"
  | "refunded";
export type EntitlementStatus = "active" | "suspended" | "revoked";

export interface Course {
  id: string;
  slug: string;
  title: string;
  subtitle?: string | null;
  description: string;
  course_type: CourseType;
  price: number;
  cover_image?: string | null;
  preview_url?: string | null;
  learning_outcomes: string[];
  benefits: string[];
  duration_label?: string | null; // Null unless actual duration is supplied
  pdf_storage_path?: string | null;
  has_pdf_document?: boolean;
  is_published: boolean;
  sort_order: number;
  created_at?: string;
  updated_at?: string;
}

export interface CourseModule {
  id: string;
  course_id: string;
  title: string;
  description?: string | null;
  sort_order: number;
  is_published: boolean;
  lessons?: CourseLesson[];
}

export interface CourseLesson {
  id: string;
  course_id: string;
  module_id: string;
  title: string;
  description?: string | null;
  lesson_type: "video" | "pdf" | "resource";
  storage_path?: string | null;
  duration_seconds?: number | null;
  attachments?: { name: string; storage_path: string }[];
  is_preview: boolean;
  is_published: boolean;
  sort_order: number;
  day_number?: number | null;
  min_watch_percentage?: number;
  require_sequential?: boolean;
  is_unlocked?: boolean;
  video_provider?: "google_drive" | "cloudflare_stream" | "supabase_private";
  provider_asset_id?: string | null;
  provider_url?: string | null;
  video_validation_status?: "unconfigured" | "pending" | "unverified" | "valid" | "warning" | "error";
  video_validation_message?: string | null;
  video_last_validated_at?: string | null;
  video_metadata?: Record<string, any> | null;
  has_media?: boolean;
  updated_at?: string;
}

export interface CourseOrder {
  id: string;
  order_number: string;
  user_id: string;
  course_id: string;
  customer_name: string;
  customer_email: string;
  customer_phone?: string | null;
  amount: number;
  payment_method: string;
  payment_status: CoursePaymentStatus;
  verified_by?: string | null;
  verified_at?: string | null;
  rejection_reason?: string | null;
  created_at: string;
  updated_at: string;
  course?: Course | null;
  payments?: CoursePayment[];
  entitlement?: CourseEntitlement | null;
}

export interface CoursePayment {
  id: string;
  order_id: string;
  user_id: string;
  amount: number;
  utr_reference: string;
  screenshot_path: string;
  status: "submitted" | "approved" | "rejected";
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  rejection_reason?: string | null;
  submitted_at: string;
}

export interface CourseEntitlement {
  id: string;
  user_id: string;
  course_id: string;
  order_id?: string | null;
  status: EntitlementStatus;
  granted_by?: string | null;
  granted_at: string;
  updated_at: string;
  course?: Course | null;
}

export interface LessonProgress {
  id: string;
  user_id: string;
  course_id: string;
  module_id: string;
  lesson_id: string;
  last_position_seconds: number;
  max_watched_seconds?: number;
  verified_watch_percentage?: number;
  completed: boolean;
  completed_at?: string | null;
  last_accessed_at: string;
}

export interface CourseCertificate {
  id: string;
  certificate_code: string;
  user_id: string;
  course_id: string;
  student_name: string;
  course_title: string;
  completion_date: string;
  issued_at: string;
  status: "valid" | "revoked";
  revoked_at?: string | null;
  revoked_by?: string | null;
  revocation_reason?: string | null;
  reissued_from_id?: string | null;
}

export interface PublicCertificateVerification {
  found: boolean;
  certificate_code?: string;
  student_name?: string;
  course_title?: string;
  completion_date?: string;
  issued_at?: string;
  status?: "valid" | "revoked";
  revoked_at?: string | null;
}

export interface AdminAuditLog {
  id: string;
  actor_id?: string | null;
  action: string;
  entity_type: string;
  entity_id: string;
  before_state?: Record<string, any> | null;
  after_state?: Record<string, any> | null;
  reason?: string | null;
  created_at: string;
}

export interface InventoryMovement {
  id: string;
  product_id: string;
  actor_id?: string | null;
  previous_stock: number;
  new_stock: number;
  delta: number;
  movement_type: "restock" | "adjustment" | "sale" | "return" | "archive";
  reason: string;
  created_at: string;
}

export const SEVEN_DAY_VIDEO_CURRICULUM = [
  { day: 1, title: "Day 1 — Introduction to Soap Making" },
  { day: 2, title: "Day 2 — Ingredients and Their Functions" },
  { day: 3, title: "Day 3 — Oils, Butters and Formulation" },
  { day: 4, title: "Day 4 — Soap Making Process" },
  { day: 5, title: "Day 5 — Colours, Fragrances and Additives" },
  { day: 6, title: "Day 6 — Moulding, Cutting and Curing" },
  { day: 7, title: "Day 7 — Final Practical Session and Review" },
] as const;

export interface AdminNotification {
  id: string;
  event_type: string;
  title: string;
  message: string;
  order_id?: string | null;
  metadata?: Record<string, any>;
  is_read: boolean;
  read_at?: string | null;
  created_at: string;
}

/**
 * Exact two initial paid courses used as catalog display metadata BEFORE
 * the SQL migration is executed on Supabase.
 * - Never grants access or bypasses database authorization.
 * - No invented lessons, counts, video durations, or fake playable URLs.
 */
export const INITIAL_ACADEMY_COURSES: Course[] = [
  {
    id: "a1000000-0000-4000-8000-000000000001",
    slug: "complete-soap-making-video-course",
    title: "Complete Soap Making Video Course",
    subtitle: "Step-by-step guided video learning from Leno-Raa",
    description:
      "A structured video-based soap making course by Leno-Raa. Course modules and uploaded videos become accessible inside My Learning immediately after your enrollment payment is verified by our team.",
    course_type: "video",
    price: 2500,
    cover_image: null,
    preview_url: null,
    learning_outcomes: [
      "Structured video-based learning modules",
      "Guided playback with automatic resume & completion tracking",
      "Private student access inside your Leno-Raa My Learning dashboard",
    ],
    benefits: [
      "Learn through uploaded Leno-Raa step-by-step videos",
      "Track completed lessons across devices",
      "Direct support from our team after enrollment",
    ],
    duration_label: null,
    is_published: true,
    sort_order: 1,
  },
  {
    id: "a1000000-0000-4000-8000-000000000002",
    slug: "soap-making-pdf-course",
    title: "Soap Making PDF Course",
    subtitle: "Comprehensive digital reference manual from Leno-Raa",
    description:
      "A digital PDF-based soap making course by Leno-Raa. Access your private in-app PDF reader and authorized temporary download links inside My Learning once your payment is verified.",
    course_type: "pdf",
    price: 1400,
    cover_image: null,
    preview_url: null,
    learning_outcomes: [
      "Structured digital PDF learning guide",
      "Private in-app PDF reader for enrolled students",
      "Secure temporary download links generated after authorization",
    ],
    benefits: [
      "Read comfortably on mobile, tablet, or desktop",
      "Protected document delivery linked to your account",
      "Dedicated support for enrolled students",
    ],
    duration_label: null,
    is_published: true,
    sort_order: 2,
  },
];

export const PAYMENT_PROOF_ALLOWED_TYPES = ["image/jpeg", "image/jpg", "image/png", "image/webp"];
export const PAYMENT_PROOF_MAX_BYTES = 8 * 1024 * 1024; // 8 MB
export const PROGRESS_SAVE_THROTTLE_MS = 12_000; // Save playback progress every 12 seconds max

export function validatePaymentScreenshotFile(file: File | null): string | null {
  if (!file) return "Please upload your payment screenshot.";
  if (!PAYMENT_PROOF_ALLOWED_TYPES.includes(file.type)) {
    return "Invalid file type. Please upload a JPG, PNG, or WebP screenshot.";
  }
  if (file.size <= 0) {
    return "The selected file appears empty.";
  }
  if (file.size > PAYMENT_PROOF_MAX_BYTES) {
    return "Screenshot must be smaller than 8 MB.";
  }
  return null;
}

export function validateUtrReference(utr: string): string | null {
  const cleaned = utr.trim();
  if (!cleaned) return "Please enter your UPI transaction / reference ID.";
  if (cleaned.length < 6 || cleaned.length > 64) {
    return "Transaction / reference ID should be between 6 and 64 characters.";
  }
  if (!/^[a-zA-Z0-9\-_/.]+$/.test(cleaned)) {
    return "Transaction / reference ID contains invalid characters.";
  }
  return null;
}

export function formatAcademyPrice(amount: number): string {
  return `₹${new Intl.NumberFormat("en-IN").format(Math.round(amount || 0))}`;
}

export function formatDurationSeconds(seconds?: number | null): string | null {
  if (!seconds || seconds <= 0) return null;
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}
