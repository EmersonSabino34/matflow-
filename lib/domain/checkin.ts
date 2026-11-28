/**
 * Shape check for check-in tokens (v1.<a|s>.<uuid>.<window>.<sig>).
 * Verification of the signature and freshness happens in the database.
 */
export interface ParsedToken {
  kind: "a" | "s";
  ref: string;
  window: number;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseCheckinToken(token: string): ParsedToken | null {
  const parts = token.split(".");
  if (parts.length !== 5 || parts[0] !== "v1") return null;
  const [, kind, ref, win, sig] = parts;
  if ((kind !== "a" && kind !== "s") || !UUID.test(ref) || !/^\d{1,12}$/.test(win) || !/^[0-9a-f]{32}$/.test(sig)) return null;
  return { kind, ref, window: Number(win) };
}

export type CheckinResult =
  | { result: "ok"; attendance_status: "present" | "pending"; session_id: string }
  | { result: "already"; attendance_status?: string; session_id: string }
  | { result: "no_session" }
  | { result: "choose_session"; sessions: Array<{ session_id: string; class_name: string; starts_at: string; ends_at: string; enrolled: boolean }> };
