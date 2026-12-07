import { createSupabasePublicClient, hasSupabaseServerEnv } from "@/lib/supabase/server";

/** Read-only public client, or null when the site has no database settings. */
export function publicDb() {
  if (!hasSupabaseServerEnv()) return null;
  try {
    return createSupabasePublicClient();
  } catch {
    return null;
  }
}
