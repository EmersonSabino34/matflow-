import { createAdminClient } from "@/lib/supabase/admin";
import { authenticateDevice, bearer } from "@/lib/arena/feed";
import { clientIp, rateLimit, tooMany } from "@/lib/rate-limit";
import type { ArenaHeartbeat } from "@/lib/arena/types";

/** Lightweight poll: marks the display online and returns remote-control commands. */
export async function POST(request: Request) {
  const token = bearer(request);
  const limit = rateLimit(`arena-hb:${token?.slice(0, 16) ?? clientIp(request.headers)}`, 40, 60_000);
  if (!limit.ok) return tooMany(limit.retryAfter);
  const admin = createAdminClient();
  const device = await authenticateDevice(admin, token);
  if (!device) return Response.json({ error: "unauthorized" }, { status: 401 });
  const body: ArenaHeartbeat = {
    commandSeq: Number(device.command_seq),
    command: (device.command as ArenaHeartbeat["command"]) ?? null,
    effects: device.effects_enabled,
  };
  return Response.json(body, { headers: { "Cache-Control": "no-store" } });
}
