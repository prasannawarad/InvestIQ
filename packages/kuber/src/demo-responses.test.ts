import { describe, expect, it } from "vitest";
import { KUBER_CUE_GROUPS, KUBER_EXTENSION_PAGE_CUES } from "./cue-chips";
import { demoChatFallback, demoJargonFallback, jargonFallbackReply, kuberFallbackReply } from "./demo-responses";

const chips = [...KUBER_CUE_GROUPS, KUBER_EXTENSION_PAGE_CUES].flatMap((group) => [...group.chips]);
const terms = ["P/E ratio", "Market cap", "Dividend yield", "Beta"].map((t) => `${t} for Apple Inc. (AAPL)`);
const replies = [
  ...chips.map((chip) => demoChatFallback(chip)),
  ...terms.map((term) => demoJargonFallback(term)),
  kuberFallbackReply("asdf"),
  jargonFallbackReply("asdf"),
];

describe("prepared replies", () => {
  it.each(chips)("covers the chip: %s", (chip) => expect(demoChatFallback(chip)).toBeTruthy());
  it.each(terms)("covers the info button: %s", (term) => expect(demoJargonFallback(term)).toBeTruthy());

  it("gives each chip its own reply", () => {
    expect(new Set(chips.map(demoChatFallback)).size).toBe(chips.length);
  });

  it("stays plain, short and free of figures", () => {
    for (const reply of replies) {
      expect(reply).not.toMatch(/\d|%|—|probabilistic|sleeve|glide|volatility|allocation|\*|Priya/i);
      expect(reply!.split(/\s+/).length).toBeLessThan(90);
    }
  });

  it("matches the topic, not a stray number or word", () => {
    expect(demoChatFallback("is a 20% expense ratio bad?")).toMatch(/^An expense ratio/);
    expect(demoChatFallback("Why did my portfolio drop?")).toMatch(/^It is normal to feel uneasy/);
    expect(demoChatFallback("What’s an expense ratio?")).toMatch(/^An expense ratio/);
    expect(demoChatFallback("hello")).toBeNull();
  });
});
