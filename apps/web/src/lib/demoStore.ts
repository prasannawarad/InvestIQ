/**
 * Demo mode storage. Edits live in this browser only, as one JSON snapshot under a versioned key.
 * Market data is not stored: it always comes from the fixtures.
 */
import { z } from "zod";
import { getDemoFixtures } from "./demoFixtures";
import type { SupabaseDashboardData } from "./supabaseData";
import { UserError } from "./userError";

/** Bump the version when the stored shape changes; old data is then ignored. */
export const DEMO_DATA_KEY = "investiq:demo-data:v1";

const JsonRecordSchema = z.record(z.unknown());
const amount = z.number().finite();

const StoredDemoDataSchema = z.object({
  profile: z.object({
    id: z.string(),
    app_user_id: z.string(),
    name: z.string(),
    age: amount,
    occupation: z.string(),
    location: z.string(),
    currency: z.string(),
    financial_context: JsonRecordSchema,
    risk_profile: JsonRecordSchema,
    preferences: JsonRecordSchema,
  }),
  goals: z.array(
    z.object({
      id: z.string(),
      user_id: z.string(),
      external_goal_id: z.string(),
      name: z.string(),
      target_amount: amount,
      current_progress: amount,
      target_date: z.string(),
      priority: z.string(),
      flexibility: z.string(),
    }),
  ),
  portfolio: z.object({
    id: z.string(),
    user_id: z.string(),
    external_portfolio_id: z.string(),
    as_of: z.string(),
    currency: z.string(),
    summary: JsonRecordSchema,
    allocation: z
      .object({ by_asset_class: z.record(amount), target_allocation: z.record(amount) })
      .passthrough(),
    risk_metrics: JsonRecordSchema,
  }),
  holdings: z.array(
    z.object({
      id: z.string(),
      portfolio_id: z.string(),
      user_id: z.string(),
      external_holding_id: z.string(),
      symbol: z.string(),
      name: z.string(),
      asset_class: z.enum(["equity", "debt", "gold", "cash"]),
      subcategory: z.string(),
      sector: z.string(),
      quantity: amount,
      avg_buy_price: amount,
      current_price: amount,
      current_value: amount,
      unrealized_pnl: amount,
      unrealized_pnl_percent: amount,
      weight_in_portfolio: amount,
      metadata: JsonRecordSchema.nullable(),
    }),
  ),
});

type StoredDemoData = z.infer<typeof StoredDemoDataSchema>;

function readStored(): StoredDemoData | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(DEMO_DATA_KEY);
    if (!raw) return null;
    const parsed = StoredDemoDataSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/** Fixtures plus whatever this browser saved. Same ordering as the Supabase queries. */
export async function loadDemoDashboard(): Promise<SupabaseDashboardData> {
  const data = { ...(await getDemoFixtures()), ...readStored() };
  return {
    ...data,
    goals: [...data.goals].sort((a, b) => a.target_date.localeCompare(b.target_date)),
    holdings: [...data.holdings].sort((a, b) => b.current_value - a.current_value),
  };
}

export function saveDemoDashboard(data: SupabaseDashboardData): void {
  const { profile, goals, portfolio, holdings } = data;
  try {
    window.localStorage.setItem(DEMO_DATA_KEY, JSON.stringify({ profile, goals, portfolio, holdings }));
  } catch {
    throw new UserError("Could not save. Your browser is blocking storage for this site.");
  }
}

/** Forget every demo edit and go back to Priya's original portfolio. */
export function resetDemoData(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(DEMO_DATA_KEY);
  } catch {
    // Storage is blocked, so nothing was saved in the first place.
  }
}
