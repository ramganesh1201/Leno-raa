/**
 * Server-only Academy Authentication, Authorization & Cloudflare Signing helpers.
 * NEVER import this file into React client components.
 */
import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";

export function jsonResponse(data: unknown, status = 200, extraHeaders?: Record<string, string>) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "private, no-store, max-age=0",
      ...extraHeaders,
    },
  });
}

function getServerSupabaseConfig() {
  const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const supabaseKey =
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseKey) {
    throw new Error("Server Supabase environment variables are not configured.");
  }
  return { supabaseUrl, supabaseKey };
}

export async function getAuthenticatedClient(request: Request): Promise<
  | { ok: true; user: User; client: SupabaseClient; token: string }
  | { ok: false; response: Response }
> {
  const authHeader = request.headers.get("authorization") || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) {
    return {
      ok: false,
      response: jsonResponse({ error: "Authentication required. Please sign in again." }, 401),
    };
  }

  const { supabaseUrl, supabaseKey } = getServerSupabaseConfig();
  const client = createClient(supabaseUrl, supabaseKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  const { data: userRes, error } = await client.auth.getUser(token);
  if (error || !userRes?.user) {
    return {
      ok: false,
      response: jsonResponse({ error: "Session expired or invalid. Please sign in again." }, 401),
    };
  }

  return { ok: true, user: userRes.user, client, token };
}

export async function requireAdmin(request: Request) {
  const auth = await getAuthenticatedClient(request);
  if (!auth.ok) return auth;

  const { data: profile, error } = await auth.client
    .from("profiles")
    .select("role")
    .eq("id", auth.user.id)
    .maybeSingle();

  if (error || profile?.role !== "admin") {
    return {
      ok: false as const,
      response: jsonResponse({ error: "Forbidden: administrator access is required." }, 403),
    };
  }

  return auth;
}

export async function requireEntitledStudent(
  request: Request,
  courseId: string,
  lessonId?: string | null,
) {
  const auth = await getAuthenticatedClient(request);
  if (!auth.ok) return auth;

  const sb = auth.client as any;
  const { data: profile } = await auth.client
    .from("profiles")
    .select("role")
    .eq("id", auth.user.id)
    .maybeSingle();
  const isAdmin = profile?.role === "admin";

  if (!isAdmin) {
    const { data: ent } = await sb
      .from("course_entitlements")
      .select("id, status, course_id")
      .eq("user_id", auth.user.id)
      .eq("course_id", courseId)
      .eq("status", "active")
      .maybeSingle();

    if (!ent) {
      return {
        ok: false as const,
        response: jsonResponse(
          {
            error:
              "Forbidden: an active, admin-verified entitlement for this specific course is required.",
          },
          403,
        ),
      };
    }

    if (lessonId) {
      const { data: unlocked, error: unlockErr } = await sb.rpc("is_lesson_unlocked", {
        p_user_id: auth.user.id,
        p_lesson_id: lessonId,
      });
      if (unlockErr || !unlocked) {
        return {
          ok: false as const,
          response: jsonResponse(
            {
              error:
                "Forbidden: this lesson is locked. Complete the previous day before accessing it.",
            },
            403,
          ),
        };
      }
    }
  }

  return { ...auth, isAdmin };
}

function base64UrlEncode(input: string | Uint8Array): string {
  const bytes = typeof input === "string" ? new TextEncoder().encode(input) : input;
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function pemToArrayBuffer(pem: string): ArrayBuffer {
  const clean = pem
    .replace(/\\n/g, "\n")
    .replace(/-----BEGIN (?:RSA )?PRIVATE KEY-----/g, "")
    .replace(/-----END (?:RSA )?PRIVATE KEY-----/g, "")
    .replace(/\s+/g, "");
  const raw = atob(clean);
  const buf = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) buf[i] = raw.charCodeAt(i);
  return buf.buffer;
}

/**
 * Generates a short-lived RS256 Cloudflare Stream signed playback token.
 * Requires server-side env vars:
 *   - CLOUDFLARE_STREAM_SIGNING_KEY_ID
 *   - CLOUDFLARE_STREAM_SIGNING_KEY (PEM-encoded PKCS#8 private key)
 */
export async function signCloudflareStreamToken(
  videoUid: string,
  ttlSeconds = 900,
): Promise<{ ok: true; token: string; expiresAt: string } | { ok: false; error: string }> {
  const keyId = process.env.CLOUDFLARE_STREAM_SIGNING_KEY_ID;
  const rawPem = process.env.CLOUDFLARE_STREAM_SIGNING_KEY;

  if (!keyId || !rawPem) {
    return {
      ok: false,
      error:
        "Cloudflare Stream signing keys are not configured on the server (set CLOUDFLARE_STREAM_SIGNING_KEY_ID and CLOUDFLARE_STREAM_SIGNING_KEY).",
    };
  }

  try {
    const nowSec = Math.floor(Date.now() / 1000);
    const expSec = nowSec + ttlSeconds;
    const header = { alg: "RS256", kid: keyId };
    const payload = {
      sub: videoUid,
      kid: keyId,
      exp: expSec,
      nbf: nowSec - 10,
      downloadable: false,
    };

    const signingInput = `${base64UrlEncode(JSON.stringify(header))}.${base64UrlEncode(JSON.stringify(payload))}`;
    const cryptoKey = await crypto.subtle.importKey(
      "pkcs8",
      pemToArrayBuffer(rawPem),
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["sign"],
    );

    const signature = await crypto.subtle.sign(
      "RSASSA-PKCS1-v1_5",
      cryptoKey,
      new TextEncoder().encode(signingInput),
    );

    return {
      ok: true,
      token: `${signingInput}.${base64UrlEncode(new Uint8Array(signature))}`,
      expiresAt: new Date(expSec * 1000).toISOString(),
    };
  } catch (err: any) {
    return {
      ok: false,
      error: `Failed to sign Cloudflare Stream playback token: ${err?.message || "Invalid PEM key format."}`,
    };
  }
}
