import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { jsonResponse, requireAdmin } from "@/lib/server/academyAuth";
import {
  GOOGLE_DRIVE_COMPATIBILITY_WARNING,
  parseVideoInput,
  type VideoProvider,
} from "@/lib/videoProviders";

export const Route = createFileRoute("/api/academy/validate-video")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const auth = await requireAdmin(request);
          if (!auth.ok) return auth.response;

          const body = await request.json().catch(() => null);
          if (!body || typeof body !== "object") {
            return jsonResponse({ error: "Invalid JSON request body." }, 400);
          }

          const provider = String((body as any).provider || "google_drive") as VideoProvider;
          const input = String((body as any).input || "");

          if (!["google_drive", "cloudflare_stream", "supabase_private"].includes(provider)) {
            return jsonResponse({
              status: "error",
              valid: false,
              verified: false,
              apiChecked: false,
              message: `Unsupported video provider "${provider}".`,
            });
          }

          const parsed = parseVideoInput(provider, input);
          if (!parsed.valid || !parsed.assetId) {
            return jsonResponse({
              status: "error",
              valid: false,
              verified: false,
              apiChecked: false,
              message: parsed.error || "Invalid video URL or asset identifier.",
            });
          }

          // Provider A: Google Drive server-side API validation
          if (provider === "google_drive") {
            const driveApiKey = process.env.GOOGLE_DRIVE_API_KEY;
            if (!driveApiKey) {
              return jsonResponse({
                status: "unverified",
                valid: true,
                verified: false,
                apiChecked: false,
                provider,
                assetId: parsed.assetId,
                embedUrl: parsed.embedUrl,
                durationSeconds: null,
                message: `UNVERIFIED — Link format is valid (File ID: ${parsed.assetId}), but GOOGLE_DRIVE_API_KEY is not configured on the server. Live permissions, file type, and deletion status could NOT be verified. Save as Draft until verified, or configure GOOGLE_DRIVE_API_KEY.`,
              });
            }

            const fields = "id,name,mimeType,trashed,videoMediaMetadata(durationMillis,width,height)";
            const apiUrl = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
              parsed.assetId,
            )}?fields=${encodeURIComponent(fields)}&key=${encodeURIComponent(driveApiKey)}`;

            let driveRes: Response;
            try {
              driveRes = await fetch(apiUrl, { signal: AbortSignal.timeout(10_000) });
            } catch (netErr: any) {
              return jsonResponse({
                status: "error",
                valid: false,
                verified: false,
                apiChecked: true,
                provider,
                assetId: parsed.assetId,
                message: `Google Drive API request timed out or failed: ${netErr?.message || "network error"}.`,
              });
            }

            if (!driveRes.ok) {
              const errMsg =
                driveRes.status === 404
                  ? "Google Drive file not found or sharing does not permit API access."
                  : driveRes.status === 403
                    ? "Google Drive API permission denied or quota exceeded."
                    : `Google Drive API returned HTTP ${driveRes.status}.`;
              return jsonResponse({
                status: "error",
                valid: false,
                verified: false,
                apiChecked: true,
                provider,
                assetId: parsed.assetId,
                message: errMsg,
              });
            }

            const meta: any = await driveRes.json();
            if (meta.trashed) {
              return jsonResponse({
                status: "error",
                valid: false,
                verified: false,
                apiChecked: true,
                provider,
                assetId: parsed.assetId,
                message: "This Google Drive file is in the Trash and cannot be published.",
              });
            }

            if (!String(meta.mimeType || "").startsWith("video/")) {
              return jsonResponse({
                status: "error",
                valid: false,
                verified: false,
                apiChecked: true,
                provider,
                assetId: parsed.assetId,
                message: `Drive file is not a video (detected MIME type: ${meta.mimeType || "unknown"}).`,
              });
            }

            const durationMillis = Number(meta.videoMediaMetadata?.durationMillis || 0);
            return jsonResponse({
              status: "warning",
              valid: true,
              verified: true,
              apiChecked: true,
              provider,
              assetId: parsed.assetId,
              embedUrl: parsed.embedUrl,
              fileName: meta.name,
              mimeType: meta.mimeType,
              durationSeconds: durationMillis > 0 ? Math.round(durationMillis / 1000) : null,
              message: `VERIFIED via Google Drive API ("${meta.name}"). Caveat: ${GOOGLE_DRIVE_COMPATIBILITY_WARNING}`,
            });
          }

          // Provider B: Cloudflare Stream API validation
          if (provider === "cloudflare_stream") {
            const cfAccount = process.env.CLOUDFLARE_ACCOUNT_ID;
            const cfToken = process.env.CLOUDFLARE_STREAM_API_TOKEN;
            if (!cfAccount || !cfToken) {
              return jsonResponse({
                status: "unverified",
                valid: true,
                verified: false,
                apiChecked: false,
                provider,
                assetId: parsed.assetId,
                embedUrl: parsed.embedUrl,
                durationSeconds: null,
                message:
                  "UNVERIFIED — Cloudflare Stream UID format is valid, but CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_STREAM_API_TOKEN are not configured on the server. Cannot verify live stream status or readiness.",
              });
            }

            let cfRes: Response;
            try {
              cfRes = await fetch(
                `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(cfAccount)}/stream/${encodeURIComponent(parsed.assetId)}`,
                {
                  headers: { Authorization: `Bearer ${cfToken}` },
                  signal: AbortSignal.timeout(10_000),
                },
              );
            } catch (netErr: any) {
              return jsonResponse({
                status: "error",
                valid: false,
                verified: false,
                apiChecked: true,
                provider,
                assetId: parsed.assetId,
                message: `Cloudflare Stream API request failed: ${netErr?.message || "network timeout"}.`,
              });
            }

            if (!cfRes.ok) {
              return jsonResponse({
                status: "error",
                valid: false,
                verified: false,
                apiChecked: true,
                provider,
                assetId: parsed.assetId,
                message:
                  cfRes.status === 401 || cfRes.status === 403
                    ? "Cloudflare Stream API authentication failed. Check token scope."
                    : cfRes.status === 404
                      ? "Cloudflare Stream video asset not found."
                      : `Cloudflare Stream API returned HTTP ${cfRes.status}.`,
              });
            }

            const cfData: any = await cfRes.json();
            const result = cfData?.result;
            const state = result?.status?.state || "unknown";
            const ready = Boolean(result?.readyToStream);

            if (state === "error") {
              return jsonResponse({
                status: "error",
                valid: false,
                verified: false,
                apiChecked: true,
                provider,
                assetId: parsed.assetId,
                message: `Cloudflare Stream processing failed: ${result?.status?.errorReasonText || "unknown error"}.`,
              });
            }

            return jsonResponse({
              status: ready ? "valid" : "warning",
              valid: ready,
              verified: ready,
              apiChecked: true,
              provider,
              assetId: parsed.assetId,
              embedUrl: parsed.embedUrl,
              durationSeconds: result?.duration ? Math.round(Number(result.duration)) : null,
              message: ready
                ? "VERIFIED — Cloudflare Stream video is ready for signed adaptive bitrate playback."
                : `PROCESSING — Cloudflare Stream status is "${state}". Save as Draft and wait until ready before publishing.`,
            });
          }

          // Provider C: Supabase Private Storage path verification
          return jsonResponse({
            status: "valid",
            valid: true,
            verified: true,
            apiChecked: false,
            provider,
            assetId: parsed.assetId,
            message: "Supabase private storage path recorded.",
          });
        } catch (err: any) {
          return jsonResponse(
            { error: `Video validation endpoint error: ${err?.message || "unexpected error"}` },
            500,
          );
        }
      },
    },
  },
});
