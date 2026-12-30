import { describe, expect, it } from "vitest";
import { resolveDemoMode } from "./localDemo";

const real = { url: "https://abcdefgh.supabase.co", anonKey: "eyJhbGciOi.real.key" };

describe("resolveDemoMode", () => {
  it("is on with no env at all", () => {
    expect(resolveDemoMode({})).toBe(true);
  });

  it("is on for the .env.example placeholders", () => {
    expect(resolveDemoMode({ url: "your_supabase_url", anonKey: "your_supabase_anon_key" })).toBe(true);
    expect(resolveDemoMode({ ...real, anonKey: "your_supabase_anon_key" })).toBe(true);
    expect(resolveDemoMode({ ...real, url: "https://your-project-ref.supabase.co" })).toBe(true);
    expect(resolveDemoMode({ ...real, url: "not a url" })).toBe(true);
  });

  it("is off for a real or local Supabase project", () => {
    expect(resolveDemoMode(real)).toBe(false);
    expect(resolveDemoMode({ ...real, url: "http://127.0.0.1:54321" })).toBe(false);
  });

  it("can be forced on only with an explicit true", () => {
    expect(resolveDemoMode({ ...real, force: "true" })).toBe(true);
    expect(resolveDemoMode({ ...real, force: "false" })).toBe(false);
  });
});
