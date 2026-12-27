/**
 * Provider-Independent Video Management Utilities
 * Supports:
 *   - Google Drive (sharing links -> normalized file ID + preview embed URL)
 *   - Cloudflare Stream (32-char video UID or stream URL -> adaptive iframe URL)
 *   - Supabase Private Storage (short-lived signed URL fallback)
 *
 * Zero fabricated playback guarantees: surfaces honest Google Drive limitations.
 */

export type VideoProvider = "google_drive" | "cloudflare_stream" | "supabase_private";
export type VideoValidationStatus = "unconfigured" | "pending" | "valid" | "warning" | "error";

export interface ParsedVideoSource {
  valid: boolean;
  provider: VideoProvider;
  assetId?: string;
  embedUrl?: string;
  error?: string;
  warning?: string;
}

export const GOOGLE_DRIVE_COMPATIBILITY_WARNING =
  "Google Drive is not a dedicated adaptive video CDN. Playback may hit buffering, quota limits, or browser cookie restrictions on paid courses. For production scale, migrate lessons to Cloudflare Stream.";

/**
 * Extracts a Google Drive file ID from supported sharing/view/preview/open/uc URLs.
 * Rejects folders, Docs, Sheets, Slides, and invalid/non-Drive URLs.
 */
export function parseGoogleDriveUrl(input: string): ParsedVideoSource {
  const raw = (input || "").trim();
  if (!raw) {
    return {
      valid: false,
      provider: "google_drive",
      error: "Please paste a Google Drive video link or file ID.",
    };
  }

  // Raw Drive file ID (25-44 URL-safe chars)
  if (/^[a-zA-Z0-9_-]{25,44}$/.test(raw)) {
    return {
      valid: true,
      provider: "google_drive",
      assetId: raw,
      embedUrl: `https://drive.google.com/file/d/${raw}/preview`,
      warning: GOOGLE_DRIVE_COMPATIBILITY_WARNING,
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return {
      valid: false,
      provider: "google_drive",
      error: "Invalid URL format. Paste a full https://drive.google.com/... video sharing link.",
    };
  }

  const host = parsed.hostname.toLowerCase();
  if (host === "docs.google.com") {
    return {
      valid: false,
      provider: "google_drive",
      error: "Google Docs/Sheets/Slides links are not supported video files.",
    };
  }

  if (host !== "drive.google.com" && host !== "www.drive.google.com") {
    return {
      valid: false,
      provider: "google_drive",
      error: "Only Google Drive URLs (drive.google.com) are accepted for this provider.",
    };
  }

  if (/\/folders\//i.test(parsed.pathname) || /\/drive\/folders/i.test(parsed.pathname)) {
    return {
      valid: false,
      provider: "google_drive",
      error: "Folder links cannot be played as a video. Paste the direct link to a single video file.",
    };
  }

  // Format 1: /file/d/<ID>/view or /preview
  const fileMatch = parsed.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]{15,60})/);
  if (fileMatch?.[1]) {
    return {
      valid: true,
      provider: "google_drive",
      assetId: fileMatch[1],
      embedUrl: `https://drive.google.com/file/d/${fileMatch[1]}/preview`,
      warning: GOOGLE_DRIVE_COMPATIBILITY_WARNING,
    };
  }

  // Format 2: /open?id=<ID> or /uc?export=...&id=<ID>
  const idParam = parsed.searchParams.get("id");
  if (idParam && /^[a-zA-Z0-9_-]{15,60}$/.test(idParam)) {
    return {
      valid: true,
      provider: "google_drive",
      assetId: idParam,
      embedUrl: `https://drive.google.com/file/d/${idParam}/preview`,
      warning: GOOGLE_DRIVE_COMPATIBILITY_WARNING,
    };
  }

  return {
    valid: false,
    provider: "google_drive",
    error:
      "Could not extract a Google Drive file ID. Use 'Copy link' on a video file (drive.google.com/file/d/.../view).",
  };
}

/**
 * Parses a Cloudflare Stream 32-char hex UID or iframe/watch URL.
 */
export function parseCloudflareStreamInput(input: string): ParsedVideoSource {
  const raw = (input || "").trim();
  if (!raw) {
    return {
      valid: false,
      provider: "cloudflare_stream",
      error: "Please enter a Cloudflare Stream video UID or playback URL.",
    };
  }

  // Direct 32-character hex UID
  if (/^[a-f0-9]{32}$/i.test(raw)) {
    const uid = raw.toLowerCase();
    return {
      valid: true,
      provider: "cloudflare_stream",
      assetId: uid,
      embedUrl: `https://iframe.videodelivery.net/${uid}`,
    };
  }

  try {
    const parsed = new URL(raw);
    const host = parsed.hostname.toLowerCase();
    const isCfHost =
      host === "iframe.videodelivery.net" ||
      host === "watch.cloudflarestream.com" ||
      host.endsWith(".cloudflarestream.com");

    if (!isCfHost) {
      return {
        valid: false,
        provider: "cloudflare_stream",
        error: "Expected a Cloudflare Stream UID (32 hex chars) or cloudflarestream.com URL.",
      };
    }

    const match = parsed.pathname.match(/\/([a-f0-9]{32})(?:\/|$)/i);
    if (match?.[1]) {
      const uid = match[1].toLowerCase();
      return {
        valid: true,
        provider: "cloudflare_stream",
        assetId: uid,
        embedUrl: `https://iframe.videodelivery.net/${uid}`,
      };
    }
  } catch {
    // Fall through to error
  }

  return {
    valid: false,
    provider: "cloudflare_stream",
    error: "Could not extract a valid 32-character Cloudflare Stream video UID.",
  };
}

export function parseVideoInput(provider: VideoProvider, input: string): ParsedVideoSource {
  if (provider === "google_drive") return parseGoogleDriveUrl(input);
  if (provider === "cloudflare_stream") return parseCloudflareStreamInput(input);
  if (!input.trim()) {
    return {
      valid: false,
      provider: "supabase_private",
      error: "No Supabase private storage path configured yet.",
    };
  }
  return {
    valid: true,
    provider: "supabase_private",
    assetId: input.trim(),
  };
}

export function buildProviderEmbedUrl(
  provider: VideoProvider,
  assetId: string | null | undefined,
  signedToken?: string | null,
): string | null {
  if (!assetId) return null;
  if (provider === "google_drive") {
    return `https://drive.google.com/file/d/${encodeURIComponent(assetId)}/preview`;
  }
  if (provider === "cloudflare_stream") {
    const tokenOrUid = signedToken || assetId;
    return `https://iframe.videodelivery.net/${encodeURIComponent(tokenOrUid)}`;
  }
  return null;
}
