export type PageClassification = {
  badgeLabel: string;
  /** True only for a story saying rates did not move. The prepared rates greeting and explanation need that. */
  ratesHeld: boolean;
  tickers: string[];
};

/** "Rate" alone is not enough: hotels and hearts have rates too. */
const RATE_POLICY =
  /\b(rbi|fomc|reserve bank of india|federal reserve|central banks?|repo rates?|interest rates?|rate (?:cut|hike|rise|decision)s?)\b/i;
const RATES_HELD = /\b(steady|unchanged|on hold|holds?|held|pause[sd]?)\b/i;
const RATES_MOVED = /\b(raise[sd]?|hike[sd]?|cuts?|lower(?:s|ed)?|increase[sd]?|slash(?:es|ed)?)\b/i;

const MARKET_TERMS =
  /\b(stock market|stock prices?|shares|share price|nasdaq|s&p 500|dow jones|earnings|equities|inflation|gdp|bond (?:market|yield|fund)s?|treasury yields?|crypto|bitcoin|etfs?|mutual funds?)\b/gi;

/** `$AAPL` or `AAPL stock`, in capitals as written. Ordinary words before "stock" are not tickers. */
function extractTickers(text: string): string[] {
  const found = [...text.matchAll(/\$([A-Z]{1,5})\b/g), ...text.matchAll(/\b([A-Z]{2,5}) (?:stock|shares)\b/g)];
  const words = new Set(["THE", "NEW", "BUY", "SELL", "TOP", "ALL", "OUR", "IN", "OF", "US", "UK", "USD"]);
  return [...new Set(found.map((match) => match[1]!))].filter((ticker) => !words.has(ticker)).slice(0, 5);
}

/**
 * Small keyword classifier that runs in the page. Rates stories must say so in the title. A market page
 * needs a ticker, a market term in the title, or two different terms in the text. Anything less is
 * "General". Only a story about rates being held gets its own greeting; the rest get the neutral one.
 */
export function classifyPage(title: string, excerpt: string): PageClassification {
  const tickers = extractTickers(`${title}\n${excerpt}`);
  if (RATE_POLICY.test(title)) {
    const ratesHeld = RATES_HELD.test(title) && !RATES_MOVED.test(title);
    return { badgeLabel: "Rates & policy", ratesHeld, tickers };
  }
  const inTitle = title.match(MARKET_TERMS) ?? [];
  const inText = new Set((excerpt.match(MARKET_TERMS) ?? []).map((term) => term.toLowerCase()));
  if (tickers.length > 0) return { badgeLabel: `Markets · ${tickers[0]}`, ratesHeld: false, tickers };
  const isMarketPage = inTitle.length > 0 || inText.size >= 2;
  return { badgeLabel: isMarketPage ? "Markets" : "General", ratesHeld: false, tickers };
}
