import { z } from "zod";

// ---------------------------------------------------------------------------
// User profile
// ---------------------------------------------------------------------------

export const GoalSchema = z.object({
  goal_id: z.string(),
  name: z.string(),
  target_amount: z.number(),
  current_progress: z.number(),
  target_date: z.string(),
  priority: z.enum(["low", "medium", "high"]),
  flexibility: z.enum(["low", "medium", "high"]),
});

export const UserProfileSchema = z.object({
  user_id: z.string(),
  version: z.string(),
  identity: z.object({
    name: z.string(),
    age: z.number(),
    occupation: z.string(),
    location: z.string(),
    currency: z.string(),
  }),
  financial_context: z.object({
    annual_income: z.number(),
    monthly_savings_capacity: z.number(),
    dependents: z.number(),
    emergency_fund_months: z.number(),
  }),
  risk_profile: z.object({
    persona: z.string(),
    persona_label: z.string(),
    risk_score: z.number(),
    risk_capacity: z.enum(["low", "medium", "high"]),
    risk_tolerance: z.enum(["low", "medium", "high"]),
  }),
  goals: z.array(GoalSchema),
  preferences: z.object({
    communication_tone: z.string(),
    explanation_depth: z.string(),
  }),
});

// ---------------------------------------------------------------------------
// Portfolio
// ---------------------------------------------------------------------------

export const HoldingSchema = z.object({
  holding_id: z.string(),
  symbol: z.string(),
  name: z.string(),
  asset_class: z.enum(["equity", "debt", "gold", "cash"]),
  subcategory: z.string(),
  sector: z.string(),
  quantity: z.number(),
  avg_buy_price: z.number(),
  current_price: z.number(),
  current_value: z.number(),
  unrealized_pnl: z.number(),
  unrealized_pnl_percent: z.number(),
  weight_in_portfolio: z.number(),
  /** Free-form extras. The engine reads `purchase_date` from here for the tax estimate. */
  metadata: z.record(z.unknown()).optional(),
});

export const PortfolioSchema = z.object({
  portfolio_id: z.string(),
  user_id: z.string(),
  as_of: z.string(),
  currency: z.string(),
  summary: z.object({
    total_value: z.number(),
    total_invested: z.number(),
    total_returns: z.number(),
    returns_percent: z.number(),
    day_change_value: z.number(),
    day_change_percent: z.number(),
    health_score: z.number(),
  }),
  allocation: z.object({
    by_asset_class: z.record(z.number()),
    target_allocation: z.record(z.number()),
    drift_from_target: z.number(),
  }),
  holdings: z.array(HoldingSchema),
});

// ---------------------------------------------------------------------------
// Market context
// ---------------------------------------------------------------------------

export const MarketContextSchema = z.object({
  market_context_id: z.string(),
  as_of: z.string(),
  market_snapshot: z.object({
    sentiment: z.string(),
    volatility_regime: z.string(),
  }),
  macro_context: z.object({
    interest_rate: z.number(),
    inflation_rate: z.number(),
  }),
  recent_events: z.array(
    z.object({
      event_id: z.string(),
      headline: z.string(),
      category: z.string(),
      impact: z.enum(["negative", "neutral", "positive"]),
      relevance_to_user: z.enum(["low", "moderate", "high"]),
      plain_summary: z.string(),
    })
  ),
});

// ---------------------------------------------------------------------------
// Rebalance recommendation — produced by @investiq/engine, narrated by Kuber
// ---------------------------------------------------------------------------

export const TradeSchema = z.object({
  action: z.enum(["buy", "sell"]),
  symbol: z.string(),
  name: z.string(),
  amount_usd: z.number(),
  reason: z.string(),
});

export const GoalImpactSchema = z.object({
  goal_id: z.string(),
  goal_name: z.string(),
  delta_months: z.number(), // positive = goal pushed back, negative = brought closer
  monthly_saving: z.number(), // this goal's part of the user's monthly savings
  months_needed: z.number().nullable(), // with the new mix; null = not reachable within 100 years
  months_left: z.number(), // until the target date
});

export const RebalanceRecommendationSchema = z.object({
  source: z.enum(["scenario", "drift", "panic"]),
  scenario_name: z.string().optional(),
  trades: z.array(TradeSchema),
  before_allocation: z.record(z.number()),
  after_allocation: z.record(z.number()),
  tax_cost_usd: z.number(),
  fees_usd: z.number(),
  goal_impacts: z.array(GoalImpactSchema),
  rationale_summary: z.string(), // one-line summary the engine produces; Kuber can rephrase
});

// ---------------------------------------------------------------------------
// User input — what the profile page may save (limits match the Postgres columns)
// ---------------------------------------------------------------------------

const MAX_MONEY = 999_999_999_999;

function isRealDate(value: string): boolean {
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export const GoalInputSchema = z.object({
  name: z.string().trim().min(1, "Give this goal a name.").max(80, "Keep the name under 80 characters."),
  target_amount: z.number().positive("The target must be more than zero.").max(MAX_MONEY),
  current_progress: z.number().min(0, "Saved so far cannot be negative.").max(MAX_MONEY),
  target_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a target date.")
    .refine(isRealDate, "Pick a real date."),
  priority: z.enum(["low", "medium", "high"]),
  flexibility: z.enum(["low", "medium", "high"]),
});

export const FinancialContextInputSchema = z.object({
  annual_income: z.number().min(0, "Income cannot be negative.").max(MAX_MONEY),
  monthly_savings_capacity: z.number().min(0, "Savings cannot be negative.").max(MAX_MONEY),
  dependents: z.number().int("Use a whole number.").min(0).max(30),
  emergency_fund_months: z.number().min(0, "Months cannot be negative.").max(600),
});

// ---------------------------------------------------------------------------
// Inferred types
// ---------------------------------------------------------------------------

export type UserProfile = z.infer<typeof UserProfileSchema>;
export type Portfolio = z.infer<typeof PortfolioSchema>;
export type Holding = z.infer<typeof HoldingSchema>;
export type Goal = z.infer<typeof GoalSchema>;
export type MarketContext = z.infer<typeof MarketContextSchema>;
export type Trade = z.infer<typeof TradeSchema>;
export type GoalImpact = z.infer<typeof GoalImpactSchema>;
export type RebalanceRecommendation = z.infer<typeof RebalanceRecommendationSchema>;
export type GoalInput = z.infer<typeof GoalInputSchema>;
export type FinancialContextInput = z.infer<typeof FinancialContextInputSchema>;
