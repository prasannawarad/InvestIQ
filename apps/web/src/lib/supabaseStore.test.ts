import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDemoFixtures } from "./demoFixtures";

type Call = { table: string; op: string; payload?: unknown; filters: Array<[string, unknown]> };
const calls: Call[] = [];
let failure: { message: string } | null = null;
let noRowMatches = false;

/** Minimal stand-in for the Supabase query builder: records each write and resolves when awaited. */
vi.mock("./supabase", () => ({
  supabase: {
    from(table: string) {
      const call: Call = { table, op: "select", filters: [] };
      const result = () => ({ data: failure ? null : { id: "row" }, error: failure });
      const start = (op: string) => (payload?: unknown) => {
        Object.assign(call, { op, payload });
        calls.push(call);
        return builder;
      };
      const builder = {
        update: start("update"),
        insert: start("insert"),
        delete: start("delete"),
        select: () => builder,
        eq(column: string, value: unknown) {
          call.filters.push([column, value]);
          return builder;
        },
        single: async () => result(),
        maybeSingle: async () => (noRowMatches ? { data: null, error: null } : result()),
        then: (resolve: (value: unknown) => void) => resolve(result()),
      };
      return builder;
    },
  },
}));

const { supabaseStore } = await import("./dataStore");
const { planDiscovery } = await import("./applyDiscoveryCommit");

beforeEach(() => {
  calls.length = 0;
  failure = null;
  noRowMatches = false;
});

describe("supabaseStore", () => {
  it("writes the portfolio first, then only the allowed holding columns, scoped to the user", async () => {
    const data = await getDemoFixtures();
    await supabaseStore.commitPortfolio(planDiscovery(data, [{ symbol: "TFHLD", amount_usd: 100 }], "2026-06-01T00:00:00Z"));

    expect(calls[0]).toMatchObject({ table: "portfolios", op: "update" });
    expect(Object.keys(calls[0].payload as object).sort()).toEqual(["allocation", "as_of", "summary", "updated_at"]);
    const updates = calls.filter((c) => c.table === "holdings" && c.op === "update");
    expect(updates).toHaveLength(13);
    expect(Object.keys(updates[0].payload as object).sort()).toEqual([
      "avg_buy_price", "current_value", "quantity", "unrealized_pnl", "unrealized_pnl_percent", "updated_at", "weight_in_portfolio",
    ]);
    expect(calls.filter((c) => c.op === "insert")).toHaveLength(1);
    expect(calls.filter((c) => c.op !== "insert").every((c) => c.filters.some(([k]) => k === "user_id"))).toBe(true);
  });

  it("only writes when the portfolio is still the version the plan was made from", async () => {
    const data = await getDemoFixtures();
    data.portfolio.updated_at = "2026-06-01T00:00:00.123456+00:00";
    noRowMatches = true;
    const change = planDiscovery(data, [{ symbol: "TFHLD", amount_usd: 100 }], "2026-06-02T00:00:00Z");
    await expect(supabaseStore.commitPortfolio(change)).rejects.toThrow(/portfolio changed/);
    expect(calls).toHaveLength(1);
    expect(calls[0].filters).toContainEqual(["updated_at", "2026-06-01T00:00:00.123456+00:00"]);
  });

  it("scopes goal writes to the user and surfaces database errors", async () => {
    await supabaseStore.deleteGoal("u", "g");
    expect(calls[0].filters).toEqual([["id", "g"], ["user_id", "u"]]);
    failure = { message: "no rows" };
    await expect(supabaseStore.updateGoal("u", "g", { name: "x" })).rejects.toThrow("no rows");
    await expect(supabaseStore.updateProfile("u", { preferences: {} })).rejects.toThrow("no rows");
  });
});
