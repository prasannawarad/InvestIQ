/** Turns a Supabase sign-in error into plain words. The original text can be technical, so it is never shown. */
export const SIGN_IN_UNREACHABLE = "We cannot reach the sign-in service right now. Please try again later, or try the demo.";

const MESSAGES: Record<string, string> = {
  invalid_credentials: "That email and password do not match. Please check them and try again.",
  email_not_confirmed: "Please confirm your email first. Look for our message in your inbox.",
  user_already_exists: "There is already an account with that email. Try signing in.",
  weak_password: "Please choose a stronger password.",
  over_request_rate_limit: "Too many tries. Please wait a few minutes.",
};

export function authMessage(error: unknown): string {
  const { name, code } = (error ?? {}) as { name?: string; code?: string };
  // supabase-js uses this name for a failed connection and for 502-504 replies. A bare fetch throws TypeError.
  if (name === "AuthRetryableFetchError" || name === "TypeError") return SIGN_IN_UNREACHABLE;
  return (code && MESSAGES[code]) || "We could not sign you in. Please try again.";
}
