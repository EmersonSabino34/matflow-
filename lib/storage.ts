import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { publicEnv } from "@/lib/env";

export const BUCKETS = {
  branding: "branding",
  studentPhotos: "student-photos",
  community: "community",
  avatars: "avatars",
} as const;

export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/** Public URL for the (public) branding bucket. */
export function brandingUrl(path: string | null | undefined) {
  if (!path) return null;
  return `${publicEnv.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${BUCKETS.branding}/${path}`;
}

/**
 * Batch-sign private object paths with the caller's client, so RLS decides
 * which ones may be signed. Returns a map path -> url (missing = not allowed).
 */
export async function signPaths(
  supabase: SupabaseClient,
  bucket: string,
  paths: Array<string | null | undefined>,
  expiresIn = 3600,
) {
  const unique = [...new Set(paths.filter((p): p is string => Boolean(p)))];
  const map = new Map<string, string>();
  if (unique.length === 0) return map;
  const { data } = await supabase.storage.from(bucket).createSignedUrls(unique, expiresIn);
  for (const item of data ?? []) {
    if (item.signedUrl && item.path) map.set(item.path, item.signedUrl);
  }
  return map;
}

export function extensionFor(mime: string) {
  return mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : mime === "image/gif" ? "gif" : "jpg";
}

export function validateImage(file: File | null, maxBytes = MAX_IMAGE_BYTES): string | null {
  if (!file || file.size === 0) return null;
  if (!(IMAGE_TYPES as readonly string[]).includes(file.type)) return "Formato não suportado. Use JPG, PNG ou WebP.";
  if (file.size > maxBytes) return `A imagem deve ter no máximo ${Math.round(maxBytes / 1024 / 1024)} MB.`;
  return null;
}
