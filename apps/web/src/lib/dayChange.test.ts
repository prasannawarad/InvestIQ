import { expect, it } from "vitest";
import { describeDayChange, formatMoment } from "./dayChange";

const today = "2026-05-01T09:00:00";
const now = new Date("2026-05-01T18:00:00");

it("shows the sign and keeps small moves muted", () => {
  expect(describeDayChange(-12, -0.24, today, now)).toEqual({
    amount: "\u2212$12", percent: "\u22120.24%", direction: "down", tone: "muted", label: "Change on the day",
    sentence: "It was down $12 today, which is a normal small move.",
  });
  expect(describeDayChange(12, 0.24, today, now)).toMatchObject({ amount: "+$12", tone: "muted" });
});

it("colours only big moves", () => {
  expect(describeDayChange(-150, -3, today, now).tone).toBe("bad");
  expect(describeDayChange(150, 3, today, now).tone).toBe("good");
  expect(describeDayChange(0, 0, today, now)).toMatchObject({ amount: "$0", percent: "0.00%", direction: "flat", tone: "muted" });
});

it("names the day when it was not today", () => {
  const old = describeDayChange(-12, -0.24, today, new Date("2026-12-30T10:00:00"));
  expect(old.sentence).toBe("It was down $12 on May 1, 2026, which is a normal small move.");
  expect(old.label).toBe("Change on May 1, 2026");
});

it("uses the viewer's own calendar day, not UTC", () => {
  const lateEvening = new Date(2026, 11, 30, 23, 30);
  expect(formatMoment(lateEvening.toISOString())).toBe("Dec 30, 2026");
  expect(formatMoment("nonsense")).toBe("an earlier day");
});
