import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { clientIp, rateLimit, tooMany } from "@/lib/rate-limit";

/** TV polls until a manager claims the code. */
export async function POST(request: Request) {
  const limit = rateLimit(`arena-status:${clientIp(request.headers)}`, 60, 60_000);
  if (!limit.ok) return tooMany(limit.retryAfter);
  const body = z
    .object({ code: z.string().regex(/^[A-Za-z0-9]{6}$/), secret: z.string().regex(/^[0-9a-f]{64}$/) })
    .safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "invalid" }, { status: 400 });
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("arena_pairing_status", { p_code: body.data.code, p_secret: body.data.secret });
  if (error) return Response.json({ error: "unavailable" }, { status: 503 });
  return Response.json({ status: data?.[0]?.status ?? "invalid" }, { headers: { "Cache-Control": "no-store" } });
}
