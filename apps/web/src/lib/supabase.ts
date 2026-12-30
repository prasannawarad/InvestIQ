import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { isLocalDemoMode } from "./localDemo";

/** Demo mode has no Supabase project. Importing this module must be safe; using the client is a bug, so say so. */
const unavailableClient = new Proxy({} as SupabaseClient, {
  get() {
    throw new Error("Supabase is not available in demo mode.");
  },
});

export const supabase: SupabaseClient = isLocalDemoMode
  ? unavailableClient
  : createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!.trim(), process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!.trim(), {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
