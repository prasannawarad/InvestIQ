import { describe, expect, it, vi } from "vitest";
import { authMessage } from "./authError";
import { withDeadline } from "./deadline";

describe("authMessage", () => {
  it("explains an unreachable service without the raw error", () => {
    const down = { name: "AuthRetryableFetchError", message: "Failed to fetch", status: 0 };
    expect(authMessage(down)).toMatch(/cannot reach the sign-in service/i);
    expect(authMessage({ ...down, status: 503 })).toMatch(/cannot reach/i);
    expect(authMessage(new TypeError("Failed to fetch"))).toMatch(/cannot reach/i);
  });

  it("uses our own words for the usual problems, and never passes on others", () => {
    expect(authMessage({ name: "AuthApiError", code: "invalid_credentials", message: "x", status: 400 })).toMatch(/do not match/);
    expect(authMessage({ name: "AuthApiError", code: "odd", message: "pg: relation missing", status: 500 })).not.toContain("pg:");
  });
});

it("withDeadline gives up on a slow promise", async () => {
  vi.useFakeTimers();
  const slow = withDeadline(new Promise(() => {}), 4_000);
  const failed = expect(slow).rejects.toThrow(/too long/);
  await vi.advanceTimersByTimeAsync(4_000);
  await failed;
  vi.useRealTimers();
  await expect(withDeadline(Promise.resolve(1), 4_000)).resolves.toBe(1);
});
