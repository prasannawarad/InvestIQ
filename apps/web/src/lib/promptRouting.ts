/**
 * Sends "what if" and "rebalance" requests to the Rebalance page, where the engine does the maths.
 * Questions that only want an explanation return null and go to chat.
 */
const REBALANCE = "/rebalance?source=scenario";

/** "How do I rebalance?" wants an answer, not a page change. */
const WANTS_EXPLANATION =
  /^(what(?!( happens| would happen)? if\b|if\b)|how (do|does|can|should|often|is|are)|why|when|which|who|explain|define|describe|tell me|is|are|did|do(?! i need)|does|has|have)\b/;

const MARKET = /\b(markets?|stocks?|shares|equities|s&p)\b/;
const FALLING = /\b(drop|fall|crash|dip|decline|slump|plunge|sink|lose|tank)(s|es|ped|ing|ed)?\b|\b(fell|lost|down)\b/;

function mentionsPercent(text: string, value: number): boolean {
  return new RegExp(`(?<![\\d.,])${value}\\s*(%|percent\\b|per cent\\b)`).test(text);
}

export function rebalanceHrefFromPrompt(prompt: string): string | null {
  const text = prompt.trim().toLowerCase().replace(/[’‘]/g, "'").replace(/^((hi|hey|hello|ok|okay|so|kuber)[,\s]+)+/, "");
  if (!text) return null;

  if (/^is it time to rebalance\b/.test(text)) return REBALANCE;
  if (WANTS_EXPLANATION.test(text)) return null;

  const whatIf = /\b(what|happens) if\b|^if\b/.test(text);

  if (MARKET.test(text) && FALLING.test(text)) {
    if (mentionsPercent(text, 20)) return `${REBALANCE}&name=market-drop-20`;
    if (mentionsPercent(text, 30)) return `${REBALANCE}&name=market-drop-30`;
    if (whatIf) return REBALANCE;
  }
  if (/\b(lose|lost|losing)\b.{0,12}\bjob\b|\blaid off\b/.test(text)) {
    return `${REBALANCE}&name=lose-job-need-emergency`;
  }
  if (
    /\b(need|withdraw|take out)\b.{0,20}(?<![\d,.])5(,?000|k)\b(?!,)/.test(text) ||
    (/\bwithdraw\b/.test(text) && mentionsPercent(text, 20)) ||
    (whatIf && /\bneed\b.{0,20}\b(money|cash)\b/.test(text))
  ) {
    return `${REBALANCE}&name=withdraw-20-percent`;
  }
  if (/\binflation\b.{0,12}\b(stays|remains|keeps|is|gets)\b.{0,12}\b(high|higher|sticky|rising|up|worse)\b/.test(text) && (whatIf || /^inflation\b/.test(text))) {
    return `${REBALANCE}&name=inflation-stays-high`;
  }
  if (/\btoo\s+(risky|much|heavy)\b.*\b(stocks?|equity|equities|shares)\b/.test(text)) return REBALANCE;

  const command =
    /^((please|can you|could you|help me|let's|lets|i want to|i'd like to|i need to|open|go to|take me to|run|show me|should i|do i need to)\s+)*(a\s+|the\s+)?rebalance\b/;
  return command.test(text) ? REBALANCE : null;
}
