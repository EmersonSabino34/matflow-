import "server-only";
import { createClient } from "@supabase/supabase-js";
import { cacheLife, cacheTag } from "next/cache";
import { publicEnv } from "@/lib/env";
import type { Database } from "./database.types";

/** Cookie-less anonymous client for public data (cacheable, RLS still applies). */
function anon() {
  return createClient<Database>(publicEnv.NEXT_PUBLIC_SUPABASE_URL, publicEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function getPublicPlans() {
  "use cache";
  cacheLife("hours");
  cacheTag("saas-plans");
  const { data } = await anon()
    .from("saas_plans")
    .select("id, code, name, description, price_monthly_cents, price_yearly_cents, currency, features, limits, trial_days")
    .eq("is_public", true)
    .order("sort_order");
  return data ?? [];
}
