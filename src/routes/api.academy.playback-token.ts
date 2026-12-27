import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import {
  jsonResponse,
  requireEntitledStudent,
  signCloudflareStreamToken,
} from "@/lib/server/academyAuth";
import { GOOGLE_DRIVE_COMPATIBILITY_WARNING } from "@/lib/videoProviders";

export const Route = createFileRoute("/api/academy/playback-token")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const body = await request.json().catch(() => null);
          const courseId = String(body?.courseId || "").trim();
          const lessonId = String(body?.lessonId || "").trim();

          if (!courseId || !lessonId) {
            return jsonResponse({ error: "courseId and lessonId are required." }, 400);
          }

          // Strict server-side auth + course entitlement + sequential unlock check
          const auth = await requireEntitledStudent(request, courseId, lessonId);
          if (!auth.ok) return auth.response;

          const sb = auth.client as any;
          const { data: lesson, error: lesErr } = await sb
            .from("course_lessons")
            .select(
              "id, course_id, title, is_published, video_provider, provider_asset_id, storage_path, video_validation_status",
            )
            .eq("id", lessonId)
            .eq("course_id", courseId)
            .maybeSingle();

          if (lesErr || !lesson) {
            return jsonResponse({ error: "Lesson not found for this course." }, 404);
          }

          if (!lesson.is_published && !auth.isAdmin) {
            return jsonResponse({ error: "This lesson is not published yet." }, 403);
          }

          const provider = lesson.video_provider || "google_drive";

          if (provider === "cloudflare_stream") {
            if (!lesson.provider_asset_id) {
              return jsonResponse({ error: "Cloudflare Stream video asset not configured." }, 404);
            }
            const signed = await signCloudflareStreamToken(lesson.provider_asset_id, 900);
            if (!signed.ok) {
              return jsonResponse({ error: signed.error, code: "SIGNING_KEYS_MISSING" }, 503);
            }
            return jsonResponse({
              provider,
              playbackUrl: `https://iframe.videodelivery.net/${encodeURIComponent(signed.token)}`,
              expiresAt: signed.expiresAt,
              downloadPrevention: "signed_token",
            });
          }

          if (provider === "google_drive") {
            if (!lesson.provider_asset_id) {
              return jsonResponse({ error: "Google Drive video is not configured." }, 404);
            }
            return jsonResponse({
              provider,
              playbackUrl: `https://drive.google.com/file/d/${encodeURIComponent(lesson.provider_asset_id)}/preview`,
              expiresAt: null,
              downloadPrevention: "limited",
              warning: GOOGLE_DRIVE_COMPATIBILITY_WARNING,
            });
          }

          // Supabase private storage fallback (5-minute signed URL)
          if (!lesson.storage_path) {
            return jsonResponse({ error: "Private video file is not uploaded yet." }, 404);
          }

          const { data: signedUrlData, error: signErr } = await auth.client.storage
            .from("course-media-private")
            .createSignedUrl(lesson.storage_path, 300);

          if (signErr || !signedUrlData?.signedUrl) {
            return jsonResponse(
              { error: signErr?.message || "Could not authorize private video stream." },
              403,
            );
          }

          return jsonResponse({
            provider: "supabase_private",
            playbackUrl: signedUrlData.signedUrl,
            expiresAt: new Date(Date.now() + 300_000).toISOString(),
            downloadPrevention: "signed_url",
          });
        } catch (err: any) {
          return jsonResponse(
            { error: `Playback authorization failed: ${err?.message || "unexpected error"}` },
            500,
          );
        }
      },
    },
  },
});
