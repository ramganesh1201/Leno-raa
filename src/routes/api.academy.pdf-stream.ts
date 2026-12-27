import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { jsonResponse, requireEntitledStudent } from "@/lib/server/academyAuth";

export const Route = createFileRoute("/api/academy/pdf-stream")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const body = await request.json().catch(() => null);
          const courseId = String(body?.courseId || "").trim();
          const lessonId = body?.lessonId ? String(body.lessonId).trim() : null;

          if (!courseId) {
            return jsonResponse({ error: "courseId is required." }, 400);
          }

          // Strict server-side auth + course-specific entitlement check
          const auth = await requireEntitledStudent(request, courseId, lessonId);
          if (!auth.ok) return auth.response;

          const sb = auth.client as any;
          let storagePath: string | null = null;

          if (lessonId) {
            const { data: lesson } = await sb
              .from("course_lessons")
              .select("storage_path, course_id")
              .eq("id", lessonId)
              .eq("course_id", courseId)
              .maybeSingle();
            storagePath = lesson?.storage_path || null;
          }

          if (!storagePath) {
            const { data: course } = await sb
              .from("courses")
              .select("pdf_storage_path")
              .eq("id", courseId)
              .maybeSingle();
            storagePath = course?.pdf_storage_path || null;
          }

          if (!storagePath) {
            return jsonResponse({ error: "No PDF material has been uploaded for this course yet." }, 404);
          }

          const { data: fileBlob, error: dlErr } = await auth.client.storage
            .from("course-media-private")
            .download(storagePath);

          if (dlErr || !fileBlob) {
            return jsonResponse(
              { error: dlErr?.message || "Unable to authorize PDF stream from private storage." },
              403,
            );
          }

          const bytes = await fileBlob.arrayBuffer();
          return new Response(bytes, {
            status: 200,
            headers: {
              "Content-Type": "application/pdf",
              "Content-Disposition": "inline",
              "Cache-Control": "private, no-store, max-age=0",
              "X-Content-Type-Options": "nosniff",
            },
          });
        } catch (err: any) {
          return jsonResponse(
            { error: `PDF authorization failed: ${err?.message || "unexpected error"}` },
            500,
          );
        }
      },
    },
  },
});
