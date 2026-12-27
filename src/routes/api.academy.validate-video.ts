import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import {
  GOOGLE_DRIVE_COMPATIBILITY_WARNING,
  parseVideoInput,
  type VideoProvider,
} from "@/lib/videoProviders";

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

export const Route = createFileRoute("/api/academy/validate-video")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const authHeader = request.headers.get("authorization") || "";
          const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
          if (!token) {
            return json({ error: "Unauthorized: admin session token required." }, 401);
          }

          const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
          const supabaseKey =
            process.env.VITE_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY;

          if (!supabaseUrl || !supabaseKey) {
            return json({ error: "Server Supabase configuration missing." }, 500);
          }

          const serverClient = createClient(supabaseUrl, supabaseKey, {
            global: { headers: { Authorization: `Bearer ${token}` } },
          });

          const { data: userRes, error: authErr } = await serverClient.auth.getUser(token);
          if (authErr || !userRes?.user) {
            return json({ error: "Unauthorized: invalid session." }, 401);
          }

          const { data: profile } = await serverClient
            .from("profiles")
            .select("role")
            .eq("id", userRes.user.id)
            .maybeSingle();

          if (profile?.role !== "admin") {
            return json({ error: "Forbidden: administrator access required." }, 403);
          }

          const body = await request.json().catch(() => ({}));
          const provider: VideoProvider = body.provider || "google_drive";
          const input = String(body.input || "");

          const parsed = parseVideoInput(provider, input);
          if (!parsed.valid || !parsed.assetId) {
            return json({
              status: "error",
              valid: false,
              message: parsed.error || "Invalid video URL or asset ID.",
            });
          }

          // Provider A: Google Drive server-side API validation (when env key is configured)
          if (provider === "google_drive") {
            const driveApiKey = process.env.GOOGLE_DRIVE_API_KEY;
            if (!driveApiKey) {
              return json({
                status: "warning",
                valid: true,
                provider,
                assetId: parsed.assetId,
                embedUrl: parsed.embedUrl,
                durationSeconds: null,
                apiChecked: false,
                message: `Link format is valid (File ID: ${parsed.assetId}). Server-side Drive API verification is skipped until GOOGLE_DRIVE_API_KEY is configured in server environment variables. ${GOOGLE_DRIVE_COMPATIBILITY_WARNING}`,
              });
            }

            const fields = "id,name,mimeType,trashed,videoMediaMetadata(durationMillis,width,height)";
            const apiUrl = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
              parsed.assetId,
            )}?fields=${encodeURIComponent(fields)}&key=${encodeURIComponent(driveApiKey)}`;

            const driveRes = await fetch(apiUrl);
            if (!driveRes.ok) {
              const errMsg =
                driveRes.status === 404
                  ? "Google Drive file not found or not accessible to the configured API identity."
                  : driveRes.status === 403
                    ? "Permission denied or quota exceeded on Google Drive API."
                    : `Google Drive API returned HTTP ${driveRes.status}.`;
              return json({
                status: "error",
                valid: false,
                provider,
                assetId: parsed.assetId,
                apiChecked: true,
                message: errMsg,
              });
            }

            const meta: any = await driveRes.json();
            if (meta.trashed) {
              return json({
                status: "error",
                valid: false,
                provider,
                assetId: parsed.assetId,
                apiChecked: true,
                message: "This Google Drive file is in the Trash and cannot be published.",
              });
            }

            if (!String(meta.mimeType || "").startsWith("video/")) {
              return json({
                status: "error",
                valid: false,
                provider,
                assetId: parsed.assetId,
                apiChecked: true,
                message: `File is not a video (detected type: ${meta.mimeType || "unknown"}).`,
              });
            }

            const durationMillis = Number(meta.videoMediaMetadata?.durationMillis || 0);
            return json({
              status: "warning",
              valid: true,
              provider,
              assetId: parsed.assetId,
              embedUrl: parsed.embedUrl,
              fileName: meta.name,
              mimeType: meta.mimeType,
              durationSeconds: durationMillis > 0 ? Math.round(durationMillis / 1000) : null,
              apiChecked: true,
              message: `Verified video "${meta.name}" via Drive API. ${GOOGLE_DRIVE_COMPATIBILITY_WARNING}`,
            });
          }

          // Provider B: Cloudflare Stream API validation (when server creds are configured)
          if (provider === "cloudflare_stream") {
            const cfAccount = process.env.CLOUDFLARE_ACCOUNT_ID;
            const cfToken = process.env.CLOUDFLARE_STREAM_API_TOKEN;
            if (!cfAccount || !cfToken) {
              return json({
                status: "warning",
                valid: true,
                provider,
                assetId: parsed.assetId,
                embedUrl: parsed.embedUrl,
                durationSeconds: null,
                apiChecked: false,
                message:
                  "UID format is valid. Set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_STREAM_API_TOKEN in server env vars to verify live processing status and issue signed playback tokens.",
              });
            }

            const cfRes = await fetch(
              `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(cfAccount)}/stream/${encodeURIComponent(parsed.assetId)}`,
              { headers: { Authorization: `Bearer ${cfToken}` } },
            );

            if (!cfRes.ok) {
              return json({
                status: "error",
                valid: false,
                provider,
                assetId: parsed.assetId,
                apiChecked: true,
                message: `Cloudflare Stream API returned HTTP ${cfRes.status}. Verify the asset UID and token scope.`,
              });
            }

            const cfData: any = await cfRes.json();
            const result = cfData?.result;
            const state = result?.status?.state || "unknown";
            const ready = Boolean(result?.readyToStream);

            return json({
              status: ready ? "valid" : "warning",
              valid: ready || state === "inprogress" || state === "queued",
              provider,
              assetId: parsed.assetId,
              embedUrl: parsed.embedUrl,
              durationSeconds: result?.duration ? Math.round(Number(result.duration)) : null,
              apiChecked: true,
              message: ready
                ? "Cloudflare Stream video is ready for adaptive bitrate playback."
                : `Cloudflare Stream video status: ${state}. Wait until ready before publishing.`,
            });
          }

          return json({
            status: "valid",
            valid: true,
            provider,
            assetId: parsed.assetId,
            apiChecked: false,
            message: "Supabase private storage path recorded.",
          });
        } catch (err: any) {
          return json({ error: err?.message || "Video validation error." }, 500);
        }
      },
    },
  },
});
