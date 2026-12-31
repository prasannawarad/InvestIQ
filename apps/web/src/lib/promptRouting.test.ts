import { KUBER_CUE_GROUPS, KUBER_EXTENSION_PAGE_CUES } from "@investiq/kuber";
import { describe, expect, it } from "vitest";
import { rebalanceHrefFromPrompt } from "./promptRouting";

const page = "/rebalance?source=scenario";

describe("rebalanceHrefFromPrompt", () => {
  it.each([
    ["What if markets drop 20%?", `${page}&name=market-drop-20`],
    ["what if the market falls by 20 percent", `${page}&name=market-drop-20`],
    ["What would happen if stocks crash 30%?", `${page}&name=market-drop-30`],
    ["How would a 20% market drop affect me?", `${page}&name=market-drop-20`],
    ["what if the market crashes?", page],
    ["What if I need $5,000 soon?", `${page}&name=withdraw-20-percent`],
    ["I need $5k", `${page}&name=withdraw-20-percent`],
    ["What if inflation stays high?", `${page}&name=inflation-stays-high`],
    ["What if I lose my job?", `${page}&name=lose-job-need-emergency`],
    ["I lost my job", `${page}&name=lose-job-need-emergency`],
    ["Should I rebalance?", page],
    ["Hey Kuber, rebalance my portfolio", page],
    ["can you help me rebalance", page],
    ["Am I too risky in stocks?", page],
    ["is it time to rebalance?", page],
  ])("opens Rebalance for: %s", (prompt, href) => {
    expect(rebalanceHrefFromPrompt(prompt)).toBe(href);
  });

  it.each([
    "is a 20% expense ratio bad?",
    "is 30% in tech too much?",
    "I put 20% of my salary into savings",
    "30% of my friends own gold",
    "Why did the market drop 20% in 2020?",
    "How do I rebalance?",
    "How often should I rebalance?",
    "What does rebalance mean?",
    "Why should I rebalance?",
    "What is inflation and why does it stay high?",
    "What if the market drops 120%? just kidding",
    "I need $50,000 for a house",
    "I need $15,000",
    "Why did my portfolio drop?",
    "",
  ])("stays in chat for: %s", (prompt) => {
    expect(rebalanceHrefFromPrompt(prompt)?.includes("name=") ?? false).toBe(false);
  });

  it("leaves explanation questions in chat entirely", () => {
    for (const q of ["How do I rebalance?", "Why should I rebalance?", "is a 20% expense ratio bad?", "I read about rebalancing"]) {
      expect(rebalanceHrefFromPrompt(q)).toBeNull();
    }
  });

  it("routes exactly the scenario chips", () => {
    const [scenarios, ...others] = [...KUBER_CUE_GROUPS, KUBER_EXTENSION_PAGE_CUES];
    for (const chip of scenarios.chips) expect(rebalanceHrefFromPrompt(chip)).toContain("name=");
    for (const chip of others.flatMap((g) => [...g.chips])) expect(rebalanceHrefFromPrompt(chip)).toBeNull();
  });
});
