import { expect, it } from "vitest";
import { describeDayChange } from "./dayChange";

it("shows the sign and keeps small moves muted", () => {
  expect(describeDayChange(-12, -0.24)).toEqual({
    amount: "\u2212$12", percent: "\u22120.24%", direction: "down", tone: "muted",
    sentence: "It is down $12 today, which is a normal small move.",
  });
  expect(describeDayChange(12, 0.24)).toMatchObject({ amount: "+$12", tone: "muted" });
});

it("colours only big moves", () => {
  expect(describeDayChange(-150, -3).tone).toBe("bad");
  expect(describeDayChange(150, 3).tone).toBe("good");
  expect(describeDayChange(0, 0)).toMatchObject({ amount: "$0", percent: "0.00%", direction: "flat", tone: "muted" });
});
