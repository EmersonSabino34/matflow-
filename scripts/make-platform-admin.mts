/**
 * Grants MATFLOW super-admin access to an existing account.
 *   node --env-file=.env.local scripts/make-platform-admin.mts you@example.com
 * Requires SUPABASE_SECRET_KEY. Platform admins see aggregate metrics, manage
 * plans and suspend/reactivate academies — never tenant personal data.
 */
import { createClient } from "@supabase/supabase-js";

const email = process.argv[2]?.toLowerCase();
if (!email) {
  console.error("Usage: node --env-file=.env.local scripts/make-platform-admin.mts <email>");
  process.exit(1);
}
const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });

let userId: string | undefined;
for (let page = 1; !userId; page++) {
  const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
  if (error) throw error;
  userId = data.users.find((u) => u.email?.toLowerCase() === email)?.id;
  if (data.users.length < 1000) break;
}
if (!userId) {
  console.error(`No account found for ${email}. Sign up first.`);
  process.exit(1);
}
const { error } = await admin.from("platform_admins").upsert({ user_id: userId });
if (error) throw error;
console.log(`${email} is now a MATFLOW platform admin. Open /admin.`);
