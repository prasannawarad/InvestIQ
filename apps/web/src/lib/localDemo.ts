import type { Session, User } from "@supabase/supabase-js";
import { DEMO_USER } from "./demoUser";

const PLACEHOLDER_URL_MARKERS = ["your-project-ref", "your_", "placeholder", "example-investiq", "example.com"];
const PLACEHOLDER_KEYS = ["demo-anon-key", "your-public-anon-key"];
const STORAGE_KEY = "investiq-local-demo-session";
const VISITOR_DEMO_KEY = "investiq-visitor-demo";

function looksLikeRealSupabaseUrl(url: string | undefined): boolean {
  const value = url?.trim();
  if (!value || !/^https?:\/\/[^\s/]+/i.test(value)) return false;
  return !PLACEHOLDER_URL_MARKERS.some((marker) => value.toLowerCase().includes(marker));
}

function looksLikeRealSupabaseKey(key: string | undefined): boolean {
  const value = key?.trim();
  if (!value) return false;
  return !PLACEHOLDER_KEYS.includes(value) && !value.toLowerCase().startsWith("your_");
}

/** Demo mode is on when it is forced, or when Supabase has no usable URL and key. */
export function resolveDemoMode(env: { url?: string; anonKey?: string; force?: string }): boolean {
  if (env.force?.trim().toLowerCase() === "true") return true;
  return !(looksLikeRealSupabaseUrl(env.url) && looksLikeRealSupabaseKey(env.anonKey));
}

/** True after a visitor to a site with real accounts pressed "Try the demo". Always false on the server. */
function choseDemo(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(VISITOR_DEMO_KEY) === "1";
  } catch {
    return false;
  }
}

// Next.js inlines NEXT_PUBLIC_* only when each one is written out in full.
const builtForDemo = resolveDemoMode({
  url: process.env.NEXT_PUBLIC_SUPABASE_URL,
  anonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  force: process.env.NEXT_PUBLIC_DEMO_MODE,
});

/** Fixed when the page loads, so switching the demo on or off reloads the page. */
export const isLocalDemoMode = builtForDemo || choseDemo();

/** A full page load on purpose: a client-side route change would keep modules that already read the old mode. */
const loadPage = (path: string) => window.location.assign(path);

export function startVisitorDemo() {
  try {
    window.localStorage.setItem(VISITOR_DEMO_KEY, "1");
  } catch {
    return;
  }
  writeDemoSessionFlag(true);
  loadPage("/home");
}

/** Returns true when it reloaded the page, back to the real sign-in. */
export function leaveVisitorDemo(): boolean {
  if (builtForDemo || !choseDemo()) return false;
  window.localStorage.removeItem(VISITOR_DEMO_KEY);
  loadPage("/");
  return true;
}

export function isDemoUserId(userId: string | null | undefined): boolean {
  return userId === DEMO_USER.uuid;
}

export function readDemoSessionFlag(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function writeDemoSessionFlag(enabled: boolean) {
  if (typeof window === "undefined") return;
  try {
    if (enabled) {
      window.localStorage.setItem(STORAGE_KEY, "1");
    } else {
      window.localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // Ignore storage failures in restrictive browser contexts.
  }
}

export function createDemoUser(): User {
  return {
    id: DEMO_USER.uuid,
    aud: "authenticated",
    role: "authenticated",
    email: DEMO_USER.email,
    email_confirmed_at: "2026-05-01T09:00:00Z",
    confirmed_at: "2026-05-01T09:00:00Z",
    last_sign_in_at: "2026-05-01T09:00:00Z",
    phone: "",
    created_at: "2026-05-01T09:00:00Z",
    updated_at: "2026-05-01T09:00:00Z",
    app_metadata: {
      provider: "email",
      providers: ["email"],
    },
    user_metadata: {
      first_name: DEMO_USER.firstName,
      last_name: DEMO_USER.lastName,
      full_name: DEMO_USER.name,
    },
    identities: [],
  } as User;
}

export function createDemoSession(): Session {
  return {
    access_token: "investiq-local-demo-access-token",
    refresh_token: "investiq-local-demo-refresh-token",
    expires_in: 60 * 60 * 24 * 365,
    expires_at: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 365,
    token_type: "bearer",
    user: createDemoUser(),
  } as Session;
}
