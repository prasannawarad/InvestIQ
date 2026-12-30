import { describe, expect, it } from "vitest";
import { clientKey, createRateLimiter } from "./rateLimit";

describe("createRateLimiter", () => {
  it("counts each visitor separately and opens again after a minute", () => {
    const allow = createRateLimiter(2);
    expect([allow("a", 0), allow("a", 1), allow("a", 2), allow("b", 3)]).toEqual([true, true, false, true]);
    expect(allow("a", 59_999)).toBe(false);
    expect(allow("a", 60_000)).toBe(true);
  });

  it("does not grow without bound", () => {
    const allow = createRateLimiter(1);
    allow("first", 0);
    for (let i = 0; i < 5_000; i += 1) allow(`v${i}`, 1);
    expect(allow("first", 2)).toBe(true); // dropped as the oldest entry
    expect(allow("v4999", 2)).toBe(false);
  });
});

it("prefers the address Netlify sets", () => {
  const key = (headers: Record<string, string>) => clientKey(new Request("http://x", { headers }));
  expect(key({ "x-nf-client-connection-ip": "1.1.1.1", "x-forwarded-for": "9.9.9.9" })).toBe("1.1.1.1");
  expect(key({ "x-forwarded-for": "2.2.2.2, 3.3.3.3" })).toBe("2.2.2.2");
  expect(key({})).toBe("unknown");
});
