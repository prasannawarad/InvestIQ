import { describe, expect, it } from "vitest";
import { classifyPage } from "./classify";
import { getOpeningGreeting } from "./get-opening-greeting";

const page = (title: string, excerpt = "", url = "https://example.com/a") => {
  const classified = classifyPage(title, excerpt);
  return { ...classified, greeting: getOpeningGreeting({ title, url, excerpt, fingerprint: "x", classified }, "Priya") };
};

describe("classifyPage", () => {
  it("recognises a story about rates being held", () => {
    const story = page("RBI leaves rates steady as markets wait for inflation data");
    expect(story).toMatchObject({ badgeLabel: "Rates & policy", ratesHeld: true });
    expect(story.greeting).toContain("rates staying steady");
    expect(page("Fed holds interest rates", "The central bank left its policy unchanged.").ratesHeld).toBe(true);
  });

  it("does not say rates are steady when the story says they moved", () => {
    for (const title of ["Fed raises interest rates by a quarter point", "RBI cuts repo rate", "Will the Fed hike interest rates or stay on hold?"]) {
      const story = page(title);
      expect(story, title).toMatchObject({ badgeLabel: "Rates & policy", ratesHeld: false });
      expect(story.greeting).not.toContain("steady");
    }
  });

  it("does not match keywords inside other words, or everyday uses of them", () => {
    const pages: [string, string?, string?][] = [
      ["Herbicide use in gardens", "The turbine hall and the curbing of weeds."],
      ["Hotel room rates in Goa", "Rates start at 4,000 a night."],
      ["How to lower your heart rate", "A steady resting rate is healthy."],
      ["Track your parcel", "Delivery is steady.", "https://www.fedex.com/track"],
      ["James Bond films ranked", "The best Bond film."],
      ["Farmers market this Sunday", "Fresh yield from local farms."],
      ["Chicken stock recipe", "THE stock should simmer. Add new stock."],
    ];
    for (const [title, excerpt, url] of pages) {
      const result = page(title, excerpt, url);
      expect(result, title).toMatchObject({ badgeLabel: "General", ratesHeld: false, tickers: [] });
      expect(result.greeting, title).toContain("I can read this page with you");
    }
  });

  it("recognises market pages and tickers", () => {
    expect(page("Nasdaq slips after tech earnings").badgeLabel).toBe("Markets");
    expect(page("Why AAPL stock moved", "Apple shares fell.")).toMatchObject({ badgeLabel: "Markets · AAPL", tickers: ["AAPL"] });
  });
});
