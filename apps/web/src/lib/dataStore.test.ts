import { beforeEach, describe, expect, it, vi } from "vitest";
import { recommendRebalance } from "@investiq/engine";
import type { SupabaseClient } from "@supabase/supabase-js";
import { applyDiscoveryCommit } from "./applyDiscoveryCommit";
import { applyRebalanceCommit } from "./applyRebalanceCommit";
import { addGoal, deleteGoal, getVoiceEnabled, savePreferences, updateFinancialContext, updateGoal } from "./dataStore";
import { DEMO_DATA_KEY, resetDemoData } from "./demoStore";
import { DEMO_USER } from "./demoUser";
import { mapDashboardToPortfolio } from "./engineAdapter";
import { getDashboardData } from "./supabaseData";
import { PortfolioChangedError } from "./userError";

const uid = DEMO_USER.uuid;
const load = () => getDashboardData({} as SupabaseClient, uid);
const storage = new Map<string, string>();
const setItem = vi.fn((key: string, value: string) => void storage.set(key, value));

beforeEach(() => {
  storage.clear();
  setItem.mockClear();
  vi.stubGlobal("window", {
    localStorage: { getItem: (k: string) => storage.get(k) ?? null, setItem, removeItem: (k: string) => storage.delete(k) },
  });
});

const goal = {
  name: "Emergency fund",
  target_amount: 5000,
  current_progress: 100,
  target_date: "2028-02-29",
  priority: "medium",
  flexibility: "high",
} as const;

describe("demo storage", () => {
  it("has voice on until the user turns it off, and again after a reset", async () => {
    expect(await getVoiceEnabled(uid)).toBe(true);
    await savePreferences(uid, { preferences: { kuber_voice_enabled: false }, risk_profile: {} });
    expect(await getVoiceEnabled(uid)).toBe(false);
    resetDemoData();
    expect(await getVoiceEnabled(uid)).toBe(true);
  });

  it("keeps a rebalance and keeps weights, totals and allocation consistent", async () => {
    const before = await load();
    const portfolio = mapDashboardToPortfolio(before);
    const target = { equity: 50, debt: 30, gold: 5, cash: 15 };
    const rec = recommendRebalance(portfolio, target, "panic");
    expect(rec.trades.length).toBeGreaterThan(0);

    await applyRebalanceCommit(before, rec);

    const after = await load();
    const sum = after.holdings.reduce((s, h) => s + h.current_value, 0);
    expect(after.portfolio.summary.total_value).toBeCloseTo(sum, 2);
    expect(after.holdings.reduce((s, h) => s + h.weight_in_portfolio, 0)).toBeCloseTo(100, 0);
    expect(after.portfolio.allocation.target_allocation).toEqual(before.portfolio.allocation.target_allocation);
    expect(after.holdings).not.toEqual(before.holdings);
    expect(sum).toBeCloseTo(5000 - rec.tax_cost_usd, 2);
  });

  it("refuses to save over a change made in another tab", async () => {
    const staleTab = await load();
    const portfolio = mapDashboardToPortfolio(staleTab);
    const rec = recommendRebalance(portfolio, { equity: 50, debt: 30, gold: 5, cash: 15 }, "panic");
    await applyDiscoveryCommit(await load(), [{ symbol: "TFHLD", amount_usd: 125 }]);

    await expect(applyRebalanceCommit(staleTab, rec)).rejects.toThrow(PortfolioChangedError);
    await expect(applyDiscoveryCommit(staleTab, [{ symbol: "TFHLD", amount_usd: 1 }])).rejects.toThrow(/portfolio changed/);
    expect((await load()).portfolio.summary.total_value).toBe(5125);
  });

  it("does not mind a goal or setting changed in another tab", async () => {
    const data = await load();
    await addGoal(uid, goal);
    await applyDiscoveryCommit(data, [{ symbol: "TFHLD", amount_usd: 125 }]);
    expect((await load()).goals).toHaveLength(3);
  });

  it("keeps discovery buys and adds to a position bought twice", async () => {
    await applyDiscoveryCommit(await load(), [{ symbol: "TFHLD", amount_usd: 100 }]);
    await applyDiscoveryCommit(await load(), [{ symbol: "tfhld", amount_usd: 50 }]);
    const after = await load();
    expect(after.holdings.filter((h) => h.symbol === "TFHLD")).toHaveLength(1);
    expect(after.holdings.find((h) => h.symbol === "TFHLD")?.current_value).toBe(150);
    expect(after.portfolio.summary.total_value).toBe(5150);
  });

  it("rejects an empty or unknown basket without saving", async () => {
    await expect(applyDiscoveryCommit(await load(), [])).rejects.toThrow(/empty/);
    await expect(applyDiscoveryCommit(await load(), [{ symbol: "NOPE", amount_usd: 5 }])).rejects.toThrow(/NOPE/);
    expect(setItem).not.toHaveBeenCalled();
  });

  it("saves settings and finances, keeping fields the form does not show", async () => {
    await savePreferences(uid, { preferences: { communication_tone: "direct_concise" }, risk_profile: { risk_score: 8 } });
    await updateFinancialContext(uid, { monthly_savings_capacity: 750 });
    const { profile } = await load();
    expect(profile.preferences.communication_tone).toBe("direct_concise");
    expect(profile.risk_profile.risk_score).toBe(8);
    expect(profile.financial_context.monthly_savings_capacity).toBe(750);
    expect(profile.financial_context.annual_income).toBe(62000);
    expect(profile.financial_context.existing_liabilities).toHaveLength(1);
  });

  it("adds, edits and deletes goals, ordered by date", async () => {
    const added = await addGoal(uid, goal);
    expect((await load()).goals[0].id).toBe(added.id);
    const edited = await updateGoal(uid, added.id, { target_amount: 6000 });
    expect(edited).toMatchObject({ name: "Emergency fund", target_amount: 6000 });
    await deleteGoal(uid, added.id);
    expect((await load()).goals.map((g) => g.id)).toEqual(["g_001", "g_002"]);
    await expect(updateGoal(uid, added.id, { name: "x" })).rejects.toThrow(/no longer exists/);
  });

  it("rejects bad input with a readable message", async () => {
    await expect(addGoal(uid, { ...goal, name: "  " })).rejects.toThrow("Give this goal a name.");
    await expect(addGoal(uid, { ...goal, target_date: "2027-02-30" })).rejects.toThrow("Pick a real date.");
    await expect(updateFinancialContext(uid, { annual_income: -1 })).rejects.toThrow("Income cannot be negative.");
  });

  it("falls back to the fixtures when stored data is broken", async () => {
    for (const bad of ["{not json", "null", JSON.stringify({ holdings: [{ symbol: "X" }] })]) {
      storage.set(DEMO_DATA_KEY, bad);
      expect((await load()).holdings).toHaveLength(13);
    }
  });

  it("reset returns to the original portfolio", async () => {
    await applyDiscoveryCommit(await load(), [{ symbol: "TFHLD", amount_usd: 100 }]);
    resetDemoData();
    expect((await load()).holdings).toHaveLength(13);
  });

  it("says so when the browser blocks storage", async () => {
    setItem.mockImplementationOnce(() => {
      throw new Error("QuotaExceeded");
    });
    await expect(addGoal(uid, goal)).rejects.toThrow(/Could not save/);
  });
});
