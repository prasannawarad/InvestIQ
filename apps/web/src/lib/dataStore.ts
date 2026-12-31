/**
 * The one place that knows where data is saved: Supabase, or this browser in demo mode.
 * Pages call the helpers at the bottom and never branch on demo mode themselves.
 */
import {
  FinancialContextInputSchema,
  GoalInputSchema,
  type FinancialContextInput,
  type GoalInput,
} from "@investiq/data";
import type { ZodError } from "zod";
import { loadDemoDashboard, saveDemoDashboard } from "./demoStore";
import { isLocalDemoMode } from "./localDemo";
import { portfolioFingerprint, type PortfolioChange } from "./portfolioMath";
import { supabase } from "./supabase";
import type { GoalRow, JsonRecord, ProfileRow } from "./supabaseData";
import { PortfolioChangedError, UserError } from "./userError";

type ProfilePatch = Partial<Pick<ProfileRow, "financial_context" | "risk_profile" | "preferences">>;

export interface DataStore {
  commitPortfolio(change: PortfolioChange): Promise<void>;
  getProfileField(userId: string, field: "financial_context" | "preferences"): Promise<JsonRecord>;
  updateProfile(userId: string, patch: ProfilePatch): Promise<void>;
  insertGoal(userId: string, goal: GoalInput): Promise<GoalRow>;
  updateGoal(userId: string, goalId: string, patch: Partial<GoalInput>): Promise<GoalRow>;
  deleteGoal(userId: string, goalId: string): Promise<void>;
}

const GOAL_COLUMNS =
  "id,user_id,external_goal_id,name,target_amount,current_progress,target_date,priority,flexibility";

/** RLS hides rows instead of failing, so a write that must hit one row asks for that row back. */
function firstError(...results: Array<{ error: { message: string } | null }>): void {
  for (const { error } of results) if (error) throw new Error(error.message);
}

export const supabaseStore: DataStore = {
  async commitPortfolio(change) {
    const { updated_at } = change.portfolio;
    // Only the first of two competing saves finds the version it expects. The rest is not one
    // transaction, so a read in the middle of a save, or a lost connection, can still see half of it.
    const claim = supabase
      .from("portfolios")
      .update(change.portfolio)
      .eq("id", change.portfolioId)
      .eq("user_id", change.userId);
    const { updatedAt } = change.basis;
    const claimed = await (updatedAt ? claim.eq("updated_at", updatedAt) : claim).select("id").maybeSingle();
    firstError(claimed);
    if (!claimed.data) throw new PortfolioChangedError();
    for (const id of change.removedIds) {
      firstError(await supabase.from("holdings").delete().eq("id", id).eq("user_id", change.userId));
    }
    for (const h of change.updated) {
      firstError(
        await supabase
          .from("holdings")
          .update({
            quantity: h.quantity,
            avg_buy_price: h.avg_buy_price,
            current_value: h.current_value,
            unrealized_pnl: h.unrealized_pnl,
            unrealized_pnl_percent: h.unrealized_pnl_percent,
            weight_in_portfolio: h.weight_in_portfolio,
            updated_at,
          })
          .eq("id", h.id)
          .eq("user_id", h.user_id),
      );
    }
    for (const h of change.inserted) {
      firstError(
        await supabase
          .from("holdings")
          .insert({ ...h, metadata: h.metadata ?? {}, created_at: updated_at, updated_at }),
      );
    }
  },

  async getProfileField(userId, field) {
    const { data, error } = await supabase.from("profiles").select(field).eq("id", userId).single();
    if (error) throw new Error(error.message);
    return ((data as Record<string, unknown>)[field] ?? {}) as JsonRecord;
  },

  async updateProfile(userId, patch) {
    firstError(await supabase.from("profiles").update(patch).eq("id", userId).select("id").single());
  },

  async insertGoal(userId, goal) {
    const { data, error } = await supabase
      .from("goals")
      .insert({ ...goal, user_id: userId, external_goal_id: `g_${crypto.randomUUID()}` })
      .select(GOAL_COLUMNS)
      .single();
    if (error) throw new Error(error.message);
    return data as GoalRow;
  },

  async updateGoal(userId, goalId, patch) {
    const { data, error } = await supabase
      .from("goals")
      .update(patch)
      .eq("id", goalId)
      .eq("user_id", userId)
      .select(GOAL_COLUMNS)
      .single();
    if (error) throw new Error(error.message);
    return data as GoalRow;
  },

  async deleteGoal(userId, goalId) {
    firstError(await supabase.from("goals").delete().eq("id", goalId).eq("user_id", userId));
  },
};

export const demoStore: DataStore = {
  async commitPortfolio(change) {
    const data = await loadDemoDashboard();
    if (portfolioFingerprint(data) !== change.basis.fingerprint) throw new PortfolioChangedError();
    const { as_of, summary, allocation } = change.portfolio;
    saveDemoDashboard({
      ...data,
      portfolio: { ...data.portfolio, as_of, summary, allocation },
      holdings: [...change.updated, ...change.inserted],
    });
  },

  async getProfileField(_userId, field) {
    return (await loadDemoDashboard()).profile[field];
  },

  async updateProfile(_userId, patch) {
    const data = await loadDemoDashboard();
    saveDemoDashboard({ ...data, profile: { ...data.profile, ...patch } });
  },

  async insertGoal(userId, goal) {
    const data = await loadDemoDashboard();
    const id = crypto.randomUUID();
    const row: GoalRow = { ...goal, id, user_id: userId, external_goal_id: `g_${id}` };
    saveDemoDashboard({ ...data, goals: [...data.goals, row] });
    return row;
  },

  async updateGoal(_userId, goalId, patch) {
    const data = await loadDemoDashboard();
    const current = data.goals.find((g) => g.id === goalId);
    if (!current) throw new UserError("That goal no longer exists.");
    const row: GoalRow = { ...current, ...patch };
    saveDemoDashboard({ ...data, goals: data.goals.map((g) => (g.id === goalId ? row : g)) });
    return row;
  },

  async deleteGoal(_userId, goalId) {
    const data = await loadDemoDashboard();
    saveDemoDashboard({ ...data, goals: data.goals.filter((g) => g.id !== goalId) });
  },
};

export const dataStore: DataStore = isLocalDemoMode ? demoStore : supabaseStore;

/** Turns the first schema problem into a message that can be shown to the user. */
function check<T>(result: { success: true; data: T } | { success: false; error: ZodError }): T {
  if (result.success) return result.data;
  throw new UserError(result.error.issues[0]?.message ?? "Please check the form and try again.");
}

/** Saves the fields given and keeps the rest of the stored JSON (for example existing loans). */
export async function updateFinancialContext(userId: string, patch: Partial<FinancialContextInput>): Promise<void> {
  const clean = check(FinancialContextInputSchema.partial().safeParse(patch));
  const current = await dataStore.getProfileField(userId, "financial_context");
  await dataStore.updateProfile(userId, { financial_context: { ...current, ...clean } });
}

export async function savePreferences(
  userId: string,
  next: { preferences: JsonRecord; risk_profile: JsonRecord },
): Promise<void> {
  await dataStore.updateProfile(userId, next);
  announcePreferencesChange();
}

/** Lets open pages, such as the Kuber widget, pick up a changed preference without a reload. */
export const PREFERENCES_CHANGED = "investiq:preferences-changed";

export function announcePreferencesChange(): void {
  if (typeof window !== "undefined") window.dispatchEvent?.(new Event(PREFERENCES_CHANGED));
}

export function isVoiceEnabled(preferences: JsonRecord): boolean {
  const value = preferences.kuber_voice_enabled;
  return value !== false && value !== "false" && value !== "0";
}

export async function getVoiceEnabled(userId: string): Promise<boolean> {
  return isVoiceEnabled(await dataStore.getProfileField(userId, "preferences"));
}

export async function addGoal(userId: string, goal: GoalInput): Promise<GoalRow> {
  return dataStore.insertGoal(userId, check(GoalInputSchema.safeParse(goal)));
}

/** `goalId` is `GoalRow.id`, not `external_goal_id`. */
export async function updateGoal(userId: string, goalId: string, patch: Partial<GoalInput>): Promise<GoalRow> {
  return dataStore.updateGoal(userId, goalId, check(GoalInputSchema.partial().safeParse(patch)));
}

export async function deleteGoal(userId: string, goalId: string): Promise<void> {
  await dataStore.deleteGoal(userId, goalId);
}
