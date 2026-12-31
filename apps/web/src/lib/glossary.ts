/** Plain meanings, shared by the (i) tooltips and the Help page so the two never disagree. */
export const GLOSSARY = {
  "P/E ratio": "How much investors pay for each dollar of profit a company makes. A high number means they expect it to grow.",
  "Market cap": "What all of a company's shares are worth together. It tells you how big the company is.",
  "Dividend yield": "The cash an investment pays you in a year, as a percentage of its price.",
  Beta: "How much an investment tends to move when the market moves. Above 1 means bigger swings, below 1 means smaller ones.",
  "Expense ratio": "The yearly fee a fund takes, as a percentage of what you hold. It comes out of your returns, so you never see a bill.",
  NAV: "Net asset value. The price of one share of a fund, worked out from everything the fund owns.",
  AUM: "Assets under management. The total amount of money a fund looks after.",
  Diversification: "Spreading your money across different things, so one bad result does not hurt too much.",
  "Asset class": "A type of investment. InvestIQ uses four: stocks, bonds, gold and cash.",
  Rebalancing: "Selling a little of what has grown too big and buying what has become too small, so your mix matches your plan.",
  Drift: "How far your mix has moved from your plan, in percentage points.",
  "Fit score": "Our 0 to 100 estimate of how well a holding suits your risk level, your goal dates and the rest of your mix.",
} as const;

export type GlossaryTerm = keyof typeof GLOSSARY;
