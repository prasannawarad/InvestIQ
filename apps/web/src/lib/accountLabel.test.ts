import { describe, expect, it } from "vitest";
import { accountLabel } from "./accountLabel";

describe("accountLabel", () => {
  it("uses the name when there is one", () => {
    expect(accountLabel({ email: "a@example.com", user_metadata: { full_name: " Ana Lee " } })).toBe("Ana Lee");
  });
  it("never shows the demo person's name to someone else", () => {
    expect(accountLabel({ email: "a@example.com", user_metadata: {} })).toBe("a@example.com");
    expect(accountLabel({ user_metadata: { full_name: "  " } })).toBe("Your account");
    expect(accountLabel(null)).toBe("Your account");
  });
});
