/**
 * Prepared replies for when the live model cannot answer.
 * They contain no figures, because nothing here has looked at the user's portfolio.
 */

const norm = (s: string) => s.trim().toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, " ");

/** Terms come first, so "is a 20% expense ratio bad?" is read as a question about fees. */
const JARGON: Array<{ pattern: RegExp; reply: string }> = [
  {
    pattern: /\bp\/?e\b|price.{0,4}to.{0,4}earnings/,
    reply:
      "The P/E ratio compares a company's share price with the profit it makes for each share. Think of it as how many years of today's profit you would be paying for. A high P/E means investors expect the company to grow, so there is more room for disappointment. A low one can mean a bargain, or a company with problems. It is most useful for comparing similar companies, and you never need to act on it alone.",
  },
  {
    pattern: /expense ratio|fund fee|annual fee/,
    reply:
      "An expense ratio is the yearly fee a fund charges to run itself. You never get a bill, because it is taken out of the fund's returns before you see them. Even a small difference adds up when you hold a fund for many years. When two funds do the same job, the cheaper one usually leaves more money with you. You can look up the figure on the fund's own web page.",
  },
  {
    pattern: /dividend/,
    reply:
      "Dividend yield is how much cash a company or fund pays you each year, compared with its price. It is a bit like rent from a property you own. A steady yield can be a nice income, but a very high one is sometimes a warning that the price has fallen. Some good companies pay nothing and put the money back into growing. It is one clue, not a reason to buy on its own.",
  },
  {
    pattern: /\bbeta\b/,
    reply:
      "Beta tells you how much an investment tends to move when the whole market moves. Around one means it moves with the market. Higher than one means bigger ups and downs, and lower means a smoother ride. It describes the past, so it is a guide and not a promise. What matters more is whether your whole mix feels comfortable for the time you have.",
  },
  {
    pattern: /market cap/,
    reply:
      "Market cap is the total value of all of a company's shares, so it tells you how big the company is. Bigger companies tend to be steadier. Smaller ones can grow faster but usually swing around more. It does not tell you whether the price is fair. A mix of sizes helps you avoid relying on just one kind of company.",
  },
  {
    pattern: /\bdiversif/,
    reply:
      "Diversification means spreading your money across different things, so one bad result does not hurt too much. Stocks, bonds, gold and cash often move at different times. It will not stop every loss, but it usually makes the ride smoother. The Current page shows how your money is spread today.",
  },
];

const TOPICS: Array<{ pattern: RegExp; reply: string }> = [
  {
    pattern: /takeaway for my money/,
    reply:
      "I can't read this page closely right now, but here is a good way to think about it. Ask whether the story changes when you need your money or how much you can save. If it does not, it is probably news to know about and not something to act on. One article is rarely a good reason to change a long-term plan.",
  },
  {
    pattern: /red flags/,
    reply:
      "I can't check this story closely right now, but these signs are worth watching for. Be careful with promises of sure profits, pressure to act quickly, or a writer who gains if you buy. Check whether other trusted sources say the same thing. If something feels rushed, waiting a day costs you very little.",
  },
  {
    pattern: /explain the headline/,
    reply:
      "I can't read this headline closely right now. Most market headlines describe one day or one company, while your goals are years away. Try asking what actually happened, who it affects, and whether it changes your own plan. If the answer to the last one is no, you can read it and move on.",
  },
  {
    pattern: /at risk\b|too risky|how risky/,
    reply:
      "Every investment carries some risk, and the main question is whether yours fits your timing. Money you need soon is safer in steadier places like cash and bonds. Money for far-off goals has more time to recover from a dip. The Rebalance page compares your mix with your plan and shows if anything has moved too far. You do not need to decide anything today.",
  },
  {
    pattern: /what should i know today|what changed today/,
    reply:
      "The Home page has your portfolio's latest saved value and a couple of news items picked for you. A single day rarely matters much when your goals are years away. If you want one quick check, open Rebalance and see whether your mix is still close to your plan. If it is, you are done for today.",
  },
  {
    pattern: /(portfolio|holdings|investments?).{0,20}\b(drop|dropped|down|fall|fell|lost|losing)\b/,
    reply:
      "It is normal to feel uneasy when the number goes down. Prices move every day as people react to news, and a drop often touches many investments at once. You have not locked in a loss unless you sell. The Current page shows how each holding is doing. If your goals and timing have not changed, doing nothing is often a sound choice.",
  },
  {
    pattern: /\bnews\b|headlines?/,
    reply:
      "It makes sense that the news gets to you, because it is written to grab attention. Most stories do not change a plan that runs for years. What helps is asking whether the news changes when you need your money. If it does not, you can note it and carry on. A mix of different investments is there for uncertain times like these.",
  },
  {
    pattern: /(markets?|stocks?)\b.{0,30}\b(drop|fall|crash|down)|\b(drop|fall|crash) in the market/,
    reply:
      "Markets do fall from time to time, and nobody can reliably say when. Stocks usually fall the most, while bonds and cash tend to hold steadier. The Rebalance page has a what-if tool that shows how a drop could affect your own portfolio. Trying it is safe, because nothing changes until you confirm.",
  },
  {
    pattern: /inflation/,
    reply:
      "Inflation means prices rise, so the same money buys a little less each year. Cash feels it most, because it grows slowly. Investments that can grow give your money a better chance of keeping up over many years. The Rebalance page has a what-if for inflation staying high, and trying it does not change anything.",
  },
  {
    pattern: /need.{0,20}(\$|money|cash)|withdraw|emergency/,
    reply:
      "If you may need money soon, it helps to plan for it before you have to sell in a hurry. Cash and steadier holdings are usually the first place to look. Money you need shortly is best kept away from big ups and downs. The Rebalance page can show what taking money out would do to your mix.",
  },
  {
    pattern: /\bjob\b|laid off/,
    reply:
      "That is a stressful thing to think about, and planning for it is sensible. Start with your cash and how many months of bills it covers. Pausing new investments is usually gentler than selling the ones you have. The Rebalance page has a what-if for losing your job, so you can look at the options calmly.",
  },
  {
    pattern: /rebalanc|drift/,
    reply:
      "Rebalancing means nudging your mix back to the plan you chose. Over time some investments grow faster than others, so your portfolio can end up riskier than you wanted. You trim a little of what has grown and add to what has shrunk. The Rebalance page works out the amounts and shows any tax before you decide. Nothing changes until you confirm.",
  },
];

const GENERIC =
  "I can't give you a full answer to that right now, but the rest of the app still works. Home shows how you are doing, Current explains each holding, and Rebalance lets you try a what-if safely. Help has plain explanations of common words. Please ask me again in a little while.";

const JARGON_GENERIC =
  "I can't explain that one right now. The Help page has plain explanations of the most common investing words. You do not need to know every term to follow your plan, so feel free to come back to it later.";

function find(list: typeof JARGON, text: string): string | null {
  return list.find((row) => row.pattern.test(text))?.reply ?? null;
}

/** A prepared reply for a known topic, or null. */
export function demoChatFallback(rawUserMessage: string): string | null {
  const text = norm(rawUserMessage);
  return find(JARGON, text) ?? find(TOPICS, text);
}

export function demoJargonFallback(rawTerm: string): string | null {
  return find(JARGON, norm(rawTerm));
}

/** Always returns something useful to show. */
export function kuberFallbackReply(rawUserMessage: string): string {
  return demoChatFallback(rawUserMessage) ?? GENERIC;
}

export function jargonFallbackReply(rawTerm: string): string {
  return demoJargonFallback(rawTerm) ?? JARGON_GENERIC;
}
