import { createAdminClient } from "@/lib/supabase/admin";
import { clientIp, rateLimit, tooMany } from "@/lib/rate-limit";

/** TV starts pairing: returns a short code to show and a secret to keep. */
export async function POST(request: Request) {
  const limit = rateLimit(`arena-pair:${clientIp(request.headers)}`, 10, 10 * 60_000);
  if (!limit.ok) return tooMany(limit.retryAfter);
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("arena_start_pairing");
  if (error || !data?.[0]) {
    console.error("[arena] pairing failed", error?.message);
    return Response.json({ error: "unavailable" }, { status: 503 });
  }
  const { code, secret, expires_at } = data[0];
  return Response.json({ code, secret, expiresAt: expires_at }, { headers: { "Cache-Control": "no-store" } });
}
