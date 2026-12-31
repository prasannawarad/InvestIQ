import { describe, expect, it } from "vitest";
import {
  EMPTY_GOAL_FORM, financialToForm, formatDay, goalPercent, parseFinancialForm, parseGoalForm, todayLocal,
} from "./profileForm";
import { UserError, userMessage } from "./userError";

const today = "2026-12-29";
const goal = { ...EMPTY_GOAL_FORM, name: " Car ", target_amount: "$12,000", target_date: "2028-02-29" };

describe("parseGoalForm", () => {
  it("accepts typed money and trims the name", () => {
    expect(parseGoalForm(goal, today)).toEqual({
      ok: true,
      value: {
        name: "Car", target_amount: 12000, current_progress: 0, target_date: "2028-02-29",
        priority: "medium", flexibility: "medium",
      },
    });
  });

  it("gives one plain message for each bad field", () => {
    const result = parseGoalForm({ ...goal, name: " ", target_amount: "", current_progress: "-1", target_date: "" }, today);
    expect(result).toEqual({
      ok: false,
      errors: {
        name: "Give this goal a name.",
        target_amount: "Enter a number.",
        current_progress: "Saved so far cannot be negative.",
        target_date: "Pick a target date.",
      },
    });
  });

  it("blocks today and past dates, unless the goal already had that date", () => {
    for (const target_date of ["2020-01-01", today]) {
      expect(parseGoalForm({ ...goal, target_date }, today)).toMatchObject({
        ok: false, errors: { target_date: "Pick a date in the future." },
      });
    }
    expect(parseGoalForm({ ...goal, target_date: "2020-01-01" }, today, "2020-01-01").ok).toBe(true);
  });

  it("rejects text, zero and huge targets", () => {
    const message = (target_amount: string) => {
      const result = parseGoalForm({ ...goal, target_amount }, today);
      return result.ok ? null : result.errors.target_amount;
    };
    expect(message("abc")).toBe("Enter a number.");
    expect(message("0")).toBe("The target must be more than zero.");
    expect(message("9e20")).toBe("That number is too large.");
  });
});

describe("parseFinancialForm", () => {
  it("round-trips stored values", () => {
    const stored = { annual_income: 62000, monthly_savings_capacity: 500, dependents: 2, emergency_fund_months: 3 };
    expect(parseFinancialForm(financialToForm({ ...stored, existing_liabilities: [] }))).toEqual({ ok: true, value: stored });
  });

  it("does not read an empty box as zero, and wants whole dependents", () => {
    const result = parseFinancialForm({ annual_income: "", monthly_savings_capacity: "1", dependents: "1.5", emergency_fund_months: "3" });
    expect(result).toEqual({ ok: false, errors: { annual_income: "Enter a number.", dependents: "Use a whole number." } });
  });
});

describe("display helpers", () => {
  it("formats dates, today and progress", () => {
    expect(formatDay("2029-06-01")).toBe("Jun 1, 2029");
    expect(todayLocal(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
    expect(goalPercent({ current_progress: 9000, target_amount: 45000 })).toBe(20);
    expect(goalPercent({ current_progress: 10, target_amount: 5 })).toBe(100);
    expect(goalPercent({ current_progress: 10, target_amount: 0 })).toBe(0);
  });

  it("shows only messages that were written for users", () => {
    expect(userMessage(new UserError("Pick a date."), "Sorry")).toBe("Pick a date.");
    expect(userMessage(new Error("duplicate key violates goals_pkey"), "Sorry")).toBe("Sorry");
  });
});
