import { config } from "dotenv";

config({ path: ".env.test", quiet: true });
config({ path: ".env.local", quiet: true });

const required = ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "SUPABASE_SECRET_KEY"];
const missing = required.filter((k) => !process.env[k]);
if (missing.length) {
  throw new Error(
    `Integration tests need a running Supabase (npx supabase start) and env vars: ${missing.join(", ")}`,
  );
}
