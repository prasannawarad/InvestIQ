/** Turns what was typed on the profile page into values that are safe to save, or one message per field. */
import {
  FinancialContextInputSchema,
  GoalInputSchema,
  type FinancialContextInput,
  type GoalInput,
} from "@investiq/data";
import type { ZodError } from "zod";
import type { GoalRow, JsonRecord } from "./supabaseData";

export type FormText<T> = Record<keyof T, string>;
export type FormErrors<T> = Partial<Record<keyof T, string>>;
export type FormResult<T> = { ok: true; value: T } | { ok: false; errors: FormErrors<T> };

export type GoalForm = FormText<GoalInput>;
export type FinancialForm = FormText<FinancialContextInput>;

export const EMPTY_GOAL_FORM: GoalForm = {
  name: "",
  target_amount: "",
  current_progress: "0",
  target_date: "",
  priority: "medium",
  flexibility: "medium",
};

/** Today in the user's own time zone, as YYYY-MM-DD. */
export function todayLocal(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** An empty box is missing, not zero. */
function toNumber(text: string): number | undefined {
  const cleaned = text.replace(/[$,\s]/g, "");
  if (!cleaned) return undefined;
  const value = Number(cleaned);
  return Number.isFinite(value) ? value : undefined;
}

function fieldErrors<T>(error: ZodError): FormErrors<T> {
  const errors: FormErrors<T> = {};
  for (const issue of error.issues) {
    const field = issue.path[0] as keyof T;
    const isMissing = issue.code === "invalid_type" && issue.received === "undefined";
    const isTooBig = issue.code === "too_big" && issue.type === "number" && issue.message.startsWith("Number");
    errors[field] ??= isMissing ? "Enter a number." : isTooBig ? "That number is too large." : issue.message;
  }
  return errors;
}

/** `savedDate` lets someone edit a goal whose date has already passed without being forced to move it. */
export function parseGoalForm(form: GoalForm, today: string, savedDate?: string): FormResult<GoalInput> {
  const result = GoalInputSchema.safeParse({
    ...form,
    target_amount: toNumber(form.target_amount),
    current_progress: toNumber(form.current_progress),
  });
  const errors = result.success ? {} : fieldErrors<GoalInput>(result.error);
  if (!errors.target_date && form.target_date <= today && form.target_date !== savedDate) {
    errors.target_date = "Pick a date in the future.";
  }
  if (!result.success || Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, value: result.data };
}

export function parseFinancialForm(form: FinancialForm): FormResult<FinancialContextInput> {
  const result = FinancialContextInputSchema.safeParse({
    annual_income: toNumber(form.annual_income),
    monthly_savings_capacity: toNumber(form.monthly_savings_capacity),
    dependents: toNumber(form.dependents),
    emergency_fund_months: toNumber(form.emergency_fund_months),
  });
  return result.success ? { ok: true, value: result.data } : { ok: false, errors: fieldErrors(result.error) };
}

export function goalToForm(goal: GoalRow): GoalForm {
  const level = (value: string) => (["low", "medium", "high"].includes(value) ? value : "medium");
  return {
    name: goal.name,
    target_amount: String(goal.target_amount),
    current_progress: String(goal.current_progress),
    target_date: goal.target_date.slice(0, 10),
    priority: level(goal.priority),
    flexibility: level(goal.flexibility),
  };
}

export function financialToForm(context: JsonRecord): FinancialForm {
  const text = (key: string) => String(Number(context[key] ?? 0) || 0);
  return {
    annual_income: text("annual_income"),
    monthly_savings_capacity: text("monthly_savings_capacity"),
    dependents: text("dependents"),
    emergency_fund_months: text("emergency_fund_months"),
  };
}

/** Whole percent saved, from 0 to 100. */
export function goalPercent(goal: Pick<GoalRow, "current_progress" | "target_amount">): number {
  if (!(goal.target_amount > 0)) return 0;
  return Math.round(Math.max(0, Math.min(100, (goal.current_progress / goal.target_amount) * 100)));
}

/** "Jun 1, 2029", without shifting a day in time zones behind UTC. */
export function formatDay(isoDate: string): string {
  const date = new Date(`${isoDate.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return "No date set";
  return date.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });
}
