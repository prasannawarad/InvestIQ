import type { User } from "@supabase/supabase-js";

/** The name shown for the signed-in person. Email sign-ups have no name, so fall back to their address. */
export function accountLabel(user: Pick<User, "email" | "user_metadata"> | null | undefined): string {
  const name: unknown = user?.user_metadata?.full_name;
  if (typeof name === "string" && name.trim()) return name.trim();
  return user?.email || "Your account";
}
