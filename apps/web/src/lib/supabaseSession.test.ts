/**
 * The real Supabase browser client signs in, and the route client must see that session.
 * Only the network and the browser's cookie jar are fake. Not run against a real Supabase project.
 */
import { afterEach, expect, it, vi } from "vitest";

const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({ getAll: () => [...jar].map(([name, value]) => ({ name, value })), set: () => undefined }),
}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

function fakeToken(): string {
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  return `${part({ alg: "HS256" })}.${part({ sub: "user-1", exp: Math.floor(Date.now() / 1000) + 3600 })}.c2ln`;
}

it("shares a browser sign-in with the route handlers through cookies", async () => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://abcdefgh.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "public-test-key");
  vi.stubEnv("NEXT_PUBLIC_DEMO_MODE", "");

  const document = {
    addEventListener: () => undefined,
    get cookie() {
      return [...jar].map(([name, value]) => `${name}=${encodeURIComponent(value)}`).join("; ");
    },
    set cookie(line: string) {
      const [pair, ...attributes] = line.split(";");
      const at = pair.indexOf("=");
      const name = pair.slice(0, at);
      if (attributes.some((item) => /max-age=0\b/i.test(item))) jar.delete(name);
      else jar.set(name, decodeURIComponent(pair.slice(at + 1)));
    },
  };
  const location = { href: "http://localhost:3000/", hash: "", search: "" };
  vi.stubGlobal("document", document);
  vi.stubGlobal("window", { document, location, addEventListener: () => undefined, removeEventListener: () => undefined });

  const accessToken = fakeToken();
  const user = { id: "user-1", aud: "authenticated", email: "a@example.com" };
  const sentTokens: Array<string | null> = [];
  vi.stubGlobal("fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url.includes("/token")) {
      return Response.json({ access_token: accessToken, refresh_token: "r", token_type: "bearer", expires_in: 3600, user });
    }
    sentTokens.push(new Headers(init?.headers).get("authorization"));
    return Response.json(user);
  });

  vi.resetModules();
  const { supabase } = await import("./supabase");
  const { createSupabaseRouteClient } = await import("./supabaseRoute");

  const signedOut = await (await createSupabaseRouteClient()).auth.getUser();
  expect(signedOut.data.user).toBeNull();

  const { error } = await supabase.auth.signInWithPassword({ email: "a@example.com", password: "secret-password" });
  expect(error).toBeNull();
  expect([...jar.keys()].some((name) => name.startsWith("sb-abcdefgh-auth-token"))).toBe(true);

  const signedIn = await (await createSupabaseRouteClient()).auth.getUser();
  expect(signedIn.data.user?.id).toBe("user-1");
  expect(sentTokens).toContain(`Bearer ${accessToken}`);
  await supabase.auth.stopAutoRefresh();
});
