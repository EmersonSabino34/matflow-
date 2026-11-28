import { createAdminClient } from "@/lib/supabase/admin";
import { authenticateDevice, bearer, buildFeed } from "@/lib/arena/feed";
import { clientIp, rateLimit, tooMany } from "@/lib/rate-limit";

/** Slide content for a paired display (device token in Authorization header). */
export async function POST(request: Request) {
  const token = bearer(request);
  const limit = rateLimit(`arena-feed:${token?.slice(0, 16) ?? clientIp(request.headers)}`, 30, 60_000);
  if (!limit.ok) return tooMany(limit.retryAfter);
  const admin = createAdminClient();
  const device = await authenticateDevice(admin, token);
  if (!device) return Response.json({ error: "unauthorized" }, { status: 401 });
  try {
    const feed = await buildFeed(admin, device);
    return Response.json(feed, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("[arena] feed failed", err);
    return Response.json({ error: "unavailable" }, { status: 503 });
  }
}
