import { IMAGE_REGISTRY } from "./imageRegistry";

export function isPromoProductImage(dbPath: string | undefined | null): boolean {
  if (!dbPath) return false;
  let decoded = dbPath;
  try {
    decoded = decodeURIComponent(dbPath);
  } catch {
    // keep raw string
  }
  const lower = decoded.toLowerCase();
  return (
    lower.includes("rose petals soap.jpeg") ||
    lower.includes("suvarna glow oil.jpeg") ||
    lower.includes("goat milk soap.jpeg")
  );
}

export function resolveImageUrl(dbPath: string | undefined | null): string | undefined {
  if (!dbPath) return undefined;

  // 1. Extract filename (handles URLs, encoded spaces, and local paths)
  let filename = "";
  try {
    const urlObj = new URL(dbPath);
    filename = urlObj.pathname.split("/").pop() || "";
  } catch {
    filename = dbPath.split("/").pop() || "";
  }

  let decodedFilename = filename;
  try {
    decodedFilename = decodeURIComponent(filename);
  } catch {
    decodedFilename = filename;
  }

  // 2. Exact filename match first (preserves new .jpeg promotional assets)
  if (IMAGE_REGISTRY[decodedFilename]) {
    return IMAGE_REGISTRY[decodedFilename];
  }
  if (IMAGE_REGISTRY[filename]) {
    return IMAGE_REGISTRY[filename];
  }

  // 3. Normalize to WebP for checking existing registry entries
  const webpFilename = decodedFilename.replace(/\.(jpeg|jpg|png)$/i, ".webp");
  if (IMAGE_REGISTRY[webpFilename]) {
    return IMAGE_REGISTRY[webpFilename];
  }

  // 4. External URL or Supabase Storage URL
  if (dbPath.startsWith("http://") || dbPath.startsWith("https://") || dbPath.startsWith("blob:")) {
    return dbPath;
  }

  // 5. Fallback
  return dbPath;
}
